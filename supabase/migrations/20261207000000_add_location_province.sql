-- Them cot tinh/thanh cho tung diem ban, phuc vu view "Tong quan toan quy"
-- (group theo tinh -> diem ban) trong quan-dashboard. Nullable vi chua co du
-- lieu that: diem ban hien co se la null ("Chua phan loai") cho den khi duoc
-- gan tinh thu cong qua UPDATE rieng (khong doan/bia du lieu nay trong
-- migration -- phai lay tu quy, vi ten trong anh mau nhu "Nha Trang"/"Nu Cuoi
-- 4" khong phai ten tinh/thanh chinh thuc, can xac nhan tinh that cho tung
-- diem ban).
alter table public.locations add column if not exists province text;

comment on column public.locations.province
  is 'Tinh/thanh chinh thuc (vd "Khanh Hoa", khong phai ten chi nhanh nhu "Nha Trang") -- dung de group tren ban do Tong quan toan quy. Null = chua phan loai.';
