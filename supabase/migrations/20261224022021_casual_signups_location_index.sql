-- Khoa ngoai location_code khong tu tao chi muc: dashboard/tong quan dem suat vang lai
-- theo diem ban se phai quet ca bang. Them chi muc (location_code, registered_at).
create index if not exists casual_meal_signups_location_registered_idx
  on public.casual_meal_signups (location_code, registered_at);
