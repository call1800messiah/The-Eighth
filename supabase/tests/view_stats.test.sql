SELECT test.eq((SELECT count(*) FROM users WHERE view_stats), 0::bigint, 'shared stats start hidden');
