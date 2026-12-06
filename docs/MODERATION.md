# Reviewing reports

People report posts, comments and accounts from the ⋯ menu. Each report is a row in the `reports` table of the Supabase database. Content reported by three different people is hidden from everyone except its author until it is reviewed. Google Play expects reports to be handled promptly, so look at the queue at least once a day once real users arrive.

Open the Supabase dashboard, then SQL Editor.

## 1. See what is waiting

```sql
select r.created_at, r.target_type, r.reason, r.details,
       u.username as reported_user, count(*) over (partition by r.target_type, r.target_id) as reports_on_it,
       r.target_id, r.id
from reports r
join users u on u.id = r.target_user_id
where r.status = 'open'
order by reports_on_it desc, r.created_at;
```

To look at a reported post or comment:

```sql
select id, user_id, caption, image_url, created_at from snaps where id = '<target_id>';
select id, user_id, text, created_at from comments where id = '<target_id>';
```

## 2. Act

Remove a post or comment that breaks the rules:

```sql
delete from snaps where id = '<target_id>';      -- also removes its reactions and comments
delete from comments where id = '<target_id>';
```

Remove an account that keeps breaking them (deletes everything it posted):

```sql
delete from users where id = '<user_id>';
```

## 3. Close the report

```sql
update reports set status = 'actioned'  where target_type = '<type>' and target_id = '<target_id>';
update reports set status = 'dismissed' where target_type = '<type>' and target_id = '<target_id>';
```

A dismissed post stays hidden if three people reported it. To bring it back, delete its report rows:
`delete from reports where target_type = 'snap' and target_id = '<target_id>';`

## What is not built yet

- No alert when a report arrives (check the queue, or add an email or Slack notice).
- No admin screen. The queries above are the admin tool for now.
- No suspend (only delete). Add a `suspended` flag on `users` if you want a softer step.
