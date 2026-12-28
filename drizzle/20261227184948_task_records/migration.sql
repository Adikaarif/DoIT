CREATE VIEW "task_records" AS (
  SELECT p.id AS planner_id, t->>'id' AS task_id, t->>'date' AS date,
    coalesce((t->>'removed')::boolean, false) AS removed,
    (t->>'done')::integer AS reported_at,
    (t->>'actualStart')::integer AS actual_start,
    (t->>'actualEnd')::integer AS actual_end,
    (t->>'activeMinutes')::integer AS active_minutes
  FROM "public"."planners" p
  CROSS JOIN LATERAL jsonb_array_elements(p.data->'items') AS t
);