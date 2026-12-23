# Add missing menu links (live database)

In phpMyAdmin, open the live database, go to the **SQL** tab, paste this and click **Go**.
Each update should say **1 row affected**. Running it again changes nothing.

```sql
UPDATE `SiteSection`
SET content = JSON_ARRAY_INSERT(content, '$.items[1].items[1]', JSON_OBJECT('label', 'Pre-loved Paintings', 'desc', 'Paintings ready for a second home', 'to', '/paintings/pre-loved', 'icon', 'tag'))
WHERE `key` = 'navigation' AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.items[1].label')) = 'Explore' AND JSON_SEARCH(content, 'one', '/paintings/pre-loved') IS NULL;

UPDATE `SiteSection`
SET content = JSON_ARRAY_APPEND(content, '$.items[3].items', JSON_OBJECT('label', 'Collaborate with Us', 'desc', 'Brands, venues, schools & media', 'to', '/collaborate', 'icon', 'handshake'))
WHERE `key` = 'navigation' AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.items[3].label')) = 'Opportunities' AND JSON_SEARCH(content, 'one', '/collaborate') IS NULL;

UPDATE `SiteSection`
SET content = JSON_ARRAY_INSERT(content, '$.columns[0].links[1]', JSON_OBJECT('label', 'Pre-loved Paintings', 'to', '/paintings/pre-loved'))
WHERE `key` = 'footer' AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.columns[0].title')) = 'Explore' AND JSON_SEARCH(content, 'one', '/paintings/pre-loved') IS NULL;

UPDATE `SiteSection`
SET content = JSON_ARRAY_APPEND(content, '$.columns[1].links', JSON_OBJECT('label', 'Collaborate', 'to', '/collaborate'))
WHERE `key` = 'footer' AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.columns[1].title')) = 'Community' AND JSON_SEARCH(content, 'one', '/collaborate') IS NULL;
```
