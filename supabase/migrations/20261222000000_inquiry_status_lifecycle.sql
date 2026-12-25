-- Public submissions start as 'new'. Owners can progress inquiries through
-- the states accepted by inquiryStatusSchema. Keep all payload limits.
alter table public.institution_inquiries
  drop constraint chk_inquiries_payload_limits,
  add constraint chk_inquiries_payload_limits check (
    length(student_name) <= 255 and
    length(student_phone) <= 20 and
    (student_email is null or length(student_email) <= 255) and
    length(course_of_interest) <= 255 and
    status in ('new', 'contacted', 'admitted', 'closed')
  ) not valid;

alter table public.institution_inquiries
  validate constraint chk_inquiries_payload_limits;
