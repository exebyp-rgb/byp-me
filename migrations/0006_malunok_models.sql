-- Malunok: which Kie model and which mood animated the drawing; compare copies point to the original upload
ALTER TABLE malunok ADD COLUMN model TEXT;
ALTER TABLE malunok ADD COLUMN mood TEXT;
ALTER TABLE malunok ADD COLUMN parent_id INTEGER;
