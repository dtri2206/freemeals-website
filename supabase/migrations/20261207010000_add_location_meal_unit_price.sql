-- Cho phep admin nhap gia tien/suat rieng cho tung diem ban (truoc day toan
-- quy chi dung 1 gia chung qua bien moi truong MEAL_UNIT_PRICE_VND). Null =
-- diem ban nay chua duoc nhap gia rieng, tiep tuc dung gia mac dinh toan quy.
alter table public.locations add column if not exists meal_unit_price_vnd integer null
  constraint locations_meal_unit_price_vnd_non_negative check (meal_unit_price_vnd is null or meal_unit_price_vnd >= 0);

comment on column public.locations.meal_unit_price_vnd
  is 'Don gia/suat (VND) rieng cho diem ban nay, admin nhap qua quan-dashboard (tab Tong quan). Null = dung gia mac dinh toan quy (bien moi truong MEAL_UNIT_PRICE_VND).';
