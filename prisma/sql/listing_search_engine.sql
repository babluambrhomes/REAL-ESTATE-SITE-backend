-- Listing search engine view (aligned with 16 listing types)
DROP VIEW IF EXISTS listing_search_rows;

CREATE VIEW listing_search_rows AS
SELECT
  l.id AS listing_id,
  lc.id AS configuration_id,
  l.listing_code,
  l.title,
  l.slug,
  l.description,
  l.listing_type,
  l.ownership_type,
  l.listed_by,
  l.listing_status,
  l.verification_status,
  t.transaction_type,
  l.city,
  l.state,
  l.pincode,
  l.is_featured,
  l.views_count,
  l.created_at,
  l.user_id,
  l.organization_id,
  l.geog,
  l."searchVector" AS search_vector,
  t.price,
  COALESCE(dv.bedrooms, dh.bedrooms, da.bedrooms, dbf.bedrooms, dph.bedrooms, dst.bedrooms, dpg.bedrooms, dcl.bedrooms, dfh.bedrooms) AS bedrooms,
  COALESCE(dv.bathrooms, dh.bathrooms, da.bathrooms, dbf.bathrooms, dph.bathrooms, dst.bathrooms, dpg.bathrooms, dcl.bathrooms, dfh.bathrooms) AS bathrooms,
  COALESCE(dv.furnishing_status, dh.furnishing_status, da.furnishing_status, dbf.furnishing_status, dph.furnishing_status, dst.furnishing_status, dpg.furnishing_status, dcl.furnishing_status, dfh.furnishing_status, dc.furnishing_status) AS furnishing_status,
  COALESCE(dv.availability_status, dh.availability_status, da.availability_status, dbf.availability_status, dph.availability_status, dst.availability_status, dpg.availability_status, dcl.availability_status, dpl.availability_status, dal.availability_status, dfh.availability_status) AS availability_status
FROM listings l
JOIN listing_configurations lc ON lc.listing_id = l.id
LEFT JOIN listing_villa_details dv ON dv.configuration_id = lc.id
LEFT JOIN listing_house_details dh ON dh.configuration_id = lc.id
LEFT JOIN listing_apartment_details da ON da.configuration_id = lc.id
LEFT JOIN listing_builder_floor_details dbf ON dbf.configuration_id = lc.id
LEFT JOIN listing_penthouse_details dph ON dph.configuration_id = lc.id
LEFT JOIN listing_studio_details dst ON dst.configuration_id = lc.id
LEFT JOIN listing_pg_room_details dpg ON dpg.configuration_id = lc.id
LEFT JOIN listing_coliving_details dcl ON dcl.configuration_id = lc.id
LEFT JOIN listing_plot_details dpl ON dpl.configuration_id = lc.id
LEFT JOIN listing_agricultural_land_details dal ON dal.configuration_id = lc.id
LEFT JOIN listing_farm_house_details dfh ON dfh.configuration_id = lc.id
LEFT JOIN listing_commercial_details dc ON dc.configuration_id = lc.id
LEFT JOIN listing_sale_details ts ON ts.configuration_id = lc.id
LEFT JOIN listing_rent_details tr ON tr.configuration_id = lc.id
LEFT JOIN listing_lease_details tl ON tl.configuration_id = lc.id
CROSS JOIN LATERAL (
  SELECT 'SALE'::"TransactionType" AS transaction_type, ts.price
  WHERE ts.id IS NOT NULL
  UNION ALL
  SELECT 'RENT'::"TransactionType", tr.monthly_rent
  WHERE tr.id IS NOT NULL
  UNION ALL
  SELECT 'LEASE'::"TransactionType", tl.lease_amount
  WHERE tl.id IS NOT NULL
) t;
