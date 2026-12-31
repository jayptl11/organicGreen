import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Breadcrumb, ProductCard, ProductConsultLink } from "@/components/public";
import { ProductContactLinks } from "@/components/product-contact-links";
import { ProductPackGallery, ProductPicture } from "@/components/product-packaging";
import { ShareButton } from "@/components/share-button";
import { animals, catalogUrl, categories, labelFor } from "@/lib/catalog";
import { publicSiteOrigin } from "@/lib/config";
import { readPublicProduct, readPublicProductCards } from "@/lib/public-product-cache";
import { productImages } from "@/lib/packaging";
import { parseIngredientList, parseProductDetails } from "@/lib/product-details";

const getProduct = cache(readPublicProduct);
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return { title: "Sản phẩm không có sẵn" };
  const title = labelFor(product);
  const description = product.summary || categories[product.category].name + " · " + title;
  const path = "/san-pham/" + product.slug;
  const images = productImages(product);
  const cover = images.find((image) => image.view === "front") ?? images[0];
  const socialImage = cover ? { url: cover.url, alt: title } : { url: "/assets/trang-trai.webp", alt: "Trang trại Organic Green" };
  return {
    title, description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website", siteName: "Organic Green", locale: "vi_VN", images: [socialImage] },
    twitter: { card: "summary_large_image", title, description, images: [socialImage] },
  };
}

export default async function ProductPage({ params }: Props) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const origin = publicSiteOrigin();
  const shareUrl = origin ? new URL("/san-pham/" + product.slug, origin).href : undefined;
  const images = productImages(product);
  const hasGallery = images.length > 1 || images.some((image) => image.view !== "photo" || image.crop);
  const related = (await readPublicProductCards(product.category).catch(() => [])).filter((item) => item.id !== product.id
    && (!product.animal || item.animal === product.animal)).slice(0, 3);
  const parsedDetails = parseProductDetails(product.details, product.category);
  const ingredientsBlock = parsedDetails.blocks.find((block) => block.key === "ingredients");
  const ingredientItems = parseIngredientList(ingredientsBlock?.text);
  const hasIngredientsPanel = ingredientItems.length > 0;
  const remainingBlocks = hasIngredientsPanel
    ? parsedDetails.blocks.filter((block) => block.key !== "ingredients")
    : parsedDetails.blocks;
  const hasDetails = parsedDetails.lead.length > 0 || remainingBlocks.length > 0 || parsedDetails.extra.length > 0;

  const packVisual = hasGallery
    ? <ProductPackGallery key={product.id} images={images} code={product.code} />
    : <ProductPicture item={{ code: product.code, category: product.category, image_url: product.image_url, images }} />;

  return <div className="og-public og-product">
    <div className="og-public-wrap og-public-section og-product-overview">
      <Breadcrumb items={[[catalogUrl({ danhmuc: product.category }), categories[product.category].name], [null, product.code]]} />
      <div className={"product-top" + (hasIngredientsPanel ? " product-top-wide" : "")}>
        {hasIngredientsPanel ? (
          <div className="packshot packshot-with-ingredients">
            <div className="og-pack-visual-col">{packVisual}</div>
            <aside className="og-pack-ingredients" aria-label={ingredientsBlock?.title || "Thành phần"}>
              <p className="og-pack-ingredients-heading">{ingredientsBlock?.title || "Thành phần"}</p>
              <ul className="og-pack-ingredients-list">
                {ingredientItems.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </aside>
          </div>
        ) : hasGallery ? (
          <div className="packshot">{packVisual}</div>
        ) : (
          <figure className="packshot">{packVisual}</figure>
        )}
        <section className="product-copy" data-chat-code={product.code} data-chat-slug={product.slug}>
          <div className="og-product-meta-tags">
            <span className="tag">{categories[product.category].name}</span>
            <span className="tag og-product-code-tag">Mã: {product.code}</span>
          </div>
          <h1>{product.name}</h1>
          {product.summary && <p className="dim">{product.summary}</p>}
          {(product.animal || product.stage || product.group_name) && <dl className="product-facts">
            {product.animal && <div><dt>Vật nuôi</dt><dd>{animals[product.animal]}</dd></div>}
            {product.stage && <div><dt>Giai đoạn nuôi</dt><dd>{product.stage}</dd></div>}
            {product.group_name && <div><dt>Nhóm sản phẩm</dt><dd>{product.group_name}</dd></div>}
          </dl>}
          <div className="product-actions"><ProductConsultLink product={product} /><ShareButton title={labelFor(product)} publicUrl={shareUrl} /></div>
          <ProductContactLinks />
        </section>
      </div>
      {hasDetails && <section className="detail-panel detail-copy">
        <h2>Thông tin sản phẩm</h2>
        <div className="og-product-detail-blocks" data-blocks={remainingBlocks.length}>
          {parsedDetails.lead.map((text, index) => <div key={`lead-${index}`} className="og-product-detail-lead"><p>{text}</p></div>)}
          {remainingBlocks.map((block) => <div key={block.key} className="og-product-detail-item">
            <h3>{block.title}</h3>
            <p>{block.text}</p>
          </div>)}
          {parsedDetails.extra.map((text, index) => <div key={`extra-${index}`} className="og-product-detail-extra"><p>{text}</p></div>)}
        </div>
      </section>}
    </div>
    {related.length > 0 && <section className="og-product-related">
      <div className="og-public-wrap og-public-section">
        <div className="section-heading"><h2>Sản phẩm liên quan</h2><Link className="inline-link" href={catalogUrl({ danhmuc: product.category })}>Xem danh mục</Link></div>
        <div className="product-grid">{related.map((item) => <ProductCard item={item} key={item.id} />)}</div>
      </div>
    </section>}
  </div>;
}
