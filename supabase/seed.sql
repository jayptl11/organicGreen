-- Chỉ nạp vào môi trường nghiệm thu.
insert into public.products (id, code, slug, name, category, animal, stage, group_name, summary, details, image_url, status) values
  ('00000000-0000-4000-8000-000000000001', '1101S', '1101s', 'Hỗn hợp cho lợn tập ăn đến 20 kg', 'thuc-an', 'heo', 'Tập ăn', 'Thức ăn cho heo',
   'Hỗn hợp cho lợn tập ăn đến 20 kg. Bao 25 kg theo hồ sơ sản phẩm cũ.',
   E'Thành phần chính gồm ngô hạt, ngô lên men, tấm, khô đậu nành, cám gạo, bột cá, bột thịt xương, premix khoáng và vitamin.\n\nProtein thô tối thiểu 18,5%. Độ ẩm tối đa 13%. Thông tin cần đối chiếu với nhãn đang lưu hành.',
   '/assets/1101s.png', 'published'),
  ('00000000-0000-4000-8000-000000000002', '1102S+ PLUS', '1102s-plus', 'Hỗn hợp cho heo siêu nạc từ 8–20 kg', 'thuc-an', 'heo', 'Sau cai sữa', 'Thức ăn cho heo', null, null, '/assets/1102s.png', 'published'),
  ('00000000-0000-4000-8000-000000000003', 'LN1 PLUS', 'ln1-plus', 'Hỗn hợp cho heo nái mang thai', 'thuc-an', 'heo', 'Nái mang thai', 'Thức ăn cho heo', null, null, '/assets/ln1.png', 'published'),
  ('00000000-0000-4000-8000-000000000004', 'WIN 54', 'win-54', 'Hỗn hợp cho gà trắng từ 1–14 ngày tuổi', 'thuc-an', 'ga', 'Gà con', 'Thức ăn cho gà', null, null, '/assets/win54.png', 'published'),
  ('00000000-0000-4000-8000-000000000005', 'VT1', 'vt1', 'Hỗn hợp viên cho vịt, ngan từ 1–21 ngày', 'thuc-an', 'ngan-vit', 'Ngan / vịt con', 'Thức ăn cho ngan / vịt', null, null, '/assets/vt1.png', 'published')
on conflict (code) do nothing;
