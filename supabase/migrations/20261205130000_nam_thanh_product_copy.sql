-- Product copy transcribed from the packaging provided by Organic Green.
-- Update matching records without creating products or changing their publication status.
with label_copy (slug, summary, details, image_url) as (values
  ('baby', 'Thức ăn hỗn hợp cho lợn con từ 7 ngày tuổi đến 15 kg, dùng ở giai đoạn bắt đầu tập ăn.', 'BABY dành cho lợn con từ 7 ngày tuổi đến khi đạt 15 kg.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 20%, năng lượng trao đổi tối thiểu 3300 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, khô đậu, ngô đùn, đậu tương lên men, dầu thực vật, khoáng, premix, vitamin và axit amin.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/baby.webp'),
  ('1101s', 'Thức ăn hỗn hợp dùng trong giai đoạn tập ăn cho lợn con từ 7 ngày tuổi đến 20 kg.', '1101S dành cho lợn con từ 7 ngày tuổi đến khi đạt 20 kg.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 18,5%, năng lượng trao đổi tối thiểu 3250 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, khô đậu, ngô đùn, đậu tương lên men, dầu thực vật, khoáng, premix, vitamin và axit amin.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/1101s.webp'),
  ('1102s-plus', 'Thức ăn hỗn hợp cho lợn siêu nạc trong khoảng 8–20 kg. Chọn theo khối lượng đàn.', 'Dùng cho lợn siêu nạc có khối lượng từ 8 đến 20 kg.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 18%, năng lượng trao đổi tối thiểu 3200 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, lúa mì, cám mì, khô đậu tương, khoáng, premix vitamin, axit amin và dầu thực vật. Nhãn cũng ghi đậu tương lên men.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/1102s-plus.webp'),
  ('800i', 'Thức ăn hỗn hợp dành cho lợn nái trong thời kỳ mang thai.', 'Mã 800I dành riêng cho giai đoạn nái mang thai.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 14%, năng lượng trao đổi tối thiểu 2800 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, lúa mì, cám mì, khô đậu tương, khoáng, premix vitamin, axit amin và dầu thực vật. Nhãn cũng ghi đậu tương lên men.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/800i.webp'),
  ('800ii', 'Thức ăn hỗn hợp cho lợn nái đang nuôi con.', 'Mã 800II dùng trong giai đoạn nái nuôi con.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 16%, năng lượng trao đổi tối thiểu 3000 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, khô đậu, ngô đùn, đậu tương lên men, dầu thực vật, khoáng, premix, vitamin và axit amin. Nhãn cũng ghi lúa mì và cám mì.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/800ii.webp'),
  ('win-54', 'Thức ăn hỗn hợp cho gà trắng siêu thịt trong 14 ngày đầu.', 'WIN54 dùng cho gà trắng siêu thịt từ 1 đến 14 ngày tuổi.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 20,5%, năng lượng trao đổi tối thiểu 3000 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, lúa mì, cám mì, khô đậu tương, khoáng, premix vitamin, axit amin và dầu thực vật.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/win-54.webp'),
  ('win-55', 'Thức ăn hỗn hợp cho gà trắng siêu thịt ở giai đoạn 15–28 ngày tuổi.', 'WIN55 dùng cho gà trắng siêu thịt từ ngày 15 đến ngày 28.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 19%, năng lượng trao đổi tối thiểu 3000 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, lúa mì, cám mì, khô đậu tương, khoáng, premix vitamin, axit amin và dầu thực vật.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/win-55.webp'),
  ('win-74s', 'Thức ăn hỗn hợp dạng viên cho vịt và ngan siêu thịt trong 21 ngày đầu.', 'WIN74S dùng cho vịt và ngan siêu thịt từ 1 đến 21 ngày tuổi.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 19%, năng lượng trao đổi tối thiểu 3000 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, lúa mì, cám mì, khô đậu tương, khoáng, premix vitamin, axit amin và dầu thực vật.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/win-74s.webp'),
  ('win-75s', 'Thức ăn hỗn hợp dạng viên cho vịt và ngan siêu thịt từ ngày 22 đến xuất bán.', 'WIN75S dùng ở giai đoạn từ 22 ngày tuổi đến xuất bán.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 17%, năng lượng trao đổi tối thiểu 2900 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, lúa mì, cám mì, khô đậu tương, khoáng, premix vitamin, axit amin và dầu thực vật.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/win-75s.webp'),
  ('win-5', 'Thức ăn hỗn hợp cho heo con ở giai đoạn tập ăn.', 'WIN5 dành cho heo con đang làm quen với thức ăn.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 20%, năng lượng trao đổi tối thiểu 3350 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, khô đậu, ngô đùn, đậu tương lên men, dầu thực vật, khoáng, premix, vitamin và axit amin.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/win-5.webp'),
  ('gt3-plus', 'Thức ăn hỗn hợp cho gà trong giai đoạn vỗ béo.', 'GT3 PLUS dùng cho gà ở giai đoạn vỗ béo theo công dụng ghi trên nhãn.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 19%, năng lượng trao đổi tối thiểu 3050 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, lúa mì, cám mì, khô đậu tương, khoáng, premix vitamin, axit amin và dầu thực vật. Nhãn cũng ghi đậu tương lên men.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/gt3-plus.webp'),
  ('102a', 'Thức ăn hỗn hợp cho lợn siêu nạc từ 30 kg đến xuất bán.', '102A dùng cho đàn lợn siêu nạc trong giai đoạn nuôi từ 30 kg đến lúc xuất bán.

Chỉ tiêu trên nhãn. Protein thô tối thiểu 14%, năng lượng trao đổi tối thiểu 3270 kcal/kg, độ ẩm tối đa 14%.

Nhãn liệt kê ngô, khô đậu, ngô đùn, đậu tương lên men, dầu thực vật, khoáng, premix, vitamin và axit amin.

Cho ăn trực tiếp theo hướng dẫn trên bao, không cần pha với nguyên liệu khác. Luôn có nước sạch cho vật nuôi.

Bảo quản nơi khô mát và thoáng gió. Xem ngày sản xuất, số lô trên bao bì.', '/assets/packaging/102a.webp'),
  ('ln1-plus', 'Thức ăn hỗn hợp dành cho heo nái ở giai đoạn mang thai.', 'LN1 PLUS thuộc nhóm thức ăn cho heo nái mang thai. Liên hệ tư vấn để đối chiếu quy cách, chỉ tiêu dinh dưỡng và cách dùng trên nhãn đang lưu hành.', '/assets/ln1.png'),
  ('vt1', 'Thức ăn hỗn hợp dạng viên cho vịt và ngan từ 1 đến 21 ngày tuổi.', 'VT1 dành cho giai đoạn vịt, ngan con 1–21 ngày tuổi. Liên hệ tư vấn để đối chiếu chỉ tiêu dinh dưỡng và hướng dẫn trên nhãn đang lưu hành.', '/assets/vt1.png')
)
update public.products as p
set summary = label_copy.summary,
    details = label_copy.details,
    image_url = case
      when jsonb_array_length(p.images) = 0 and (p.image_url is null or p.image_url like '/assets/%') then label_copy.image_url
      else p.image_url
    end,
    updated_at = now()
from label_copy
where p.slug = label_copy.slug and p.deleted_at is null;
