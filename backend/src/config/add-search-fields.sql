-- Add company and industry fields to users table for enhanced search

ALTER TABLE users ADD COLUMN IF NOT EXISTS company VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS industry VARCHAR(255);

-- Create indexes for faster search
CREATE INDEX IF NOT EXISTS idx_users_company ON users(company);
CREATE INDEX IF NOT EXISTS idx_users_industry ON users(industry);

-- Add full-text search capability for bio (useful for interest-based search)
CREATE INDEX IF NOT EXISTS idx_users_bio_fulltext ON users USING gin(to_tsvector('english', bio));
