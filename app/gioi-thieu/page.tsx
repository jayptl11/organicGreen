import type { Metadata } from "next";
import { AboutContent } from "@/components/editorial-pages";
import { adminSession } from "@/lib/auth";
import { readSection } from "@/lib/site-content-data";

export const metadata: Metadata = {
  title: "Giới thiệu", description: "Tìm hiểu vai trò của Nam Thành và Organic Green trong chuỗi chăn nuôi.",
  alternates: { canonical: "/gioi-thieu" },
};

export default async function About() {
  const [admin, hero, story, callToAction] = await Promise.all([
    adminSession(), readSection("about-hero"), readSection("about-story"), readSection("about-cta"),
  ]);
  return <AboutContent admin={Boolean(admin)} hero={hero} story={story} callToAction={callToAction} />;
}
