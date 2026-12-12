-- Run this once after the administrator has registered through License-Pro.
update public.profiles p
set is_admin = true
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('markukrist1995@gmail.com');
