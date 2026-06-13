import { Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import pool from '../config/database';
import { UpdateProfileRequest } from '../types';
import { getOnlineUsers } from '../socket/chatHandlers';

export const updateProfileValidation = [
  body('first_name').optional().notEmpty().withMessage('First name cannot be empty'),
  body('last_name').optional().notEmpty().withMessage('Last name cannot be empty'),
  body('bio').optional().isString(),
  body('linkedin_url').optional().isURL().withMessage('LinkedIn URL must be valid'),
  body('skills').optional().isArray().withMessage('Skills must be an array'),
  body('tags').optional().isArray().withMessage('Tags must be an array'),
];

export const getProfile = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { userId } = req.params;

    const result = await pool.query(
      `SELECT id, email, first_name, last_name, bio, profile_picture,
              linkedin_url, company, industry, skills, tags, created_at, updated_at
       FROM users WHERE id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json({ user: result.rows[0] });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to get profile' });
  }
};

export const updateProfile = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const {
      first_name,
      last_name,
      bio,
      linkedin_url,
      company,
      industry,
      skills,
      tags,
    } = req.body as UpdateProfileRequest;

    // Build dynamic update query
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (first_name !== undefined) {
      updates.push(`first_name = $${paramCount++}`);
      values.push(first_name);
    }
    if (last_name !== undefined) {
      updates.push(`last_name = $${paramCount++}`);
      values.push(last_name);
    }
    if (bio !== undefined) {
      updates.push(`bio = $${paramCount++}`);
      values.push(bio);
    }
    if (linkedin_url !== undefined) {
      updates.push(`linkedin_url = $${paramCount++}`);
      values.push(linkedin_url);
    }
    if (company !== undefined) {
      updates.push(`company = $${paramCount++}`);
      values.push(company);
    }
    if (industry !== undefined) {
      updates.push(`industry = $${paramCount++}`);
      values.push(industry);
    }
    if (skills !== undefined) {
      updates.push(`skills = $${paramCount++}`);
      values.push(skills);
    }
    if (tags !== undefined) {
      updates.push(`tags = $${paramCount++}`);
      values.push(tags);
    }

    if (updates.length === 0) {
      res.status(400).json({ error: 'No fields to update' });
      return;
    }

    values.push(userId);

    const query = `
      UPDATE users
      SET ${updates.join(', ')}
      WHERE id = $${paramCount}
      RETURNING id, email, first_name, last_name, bio, profile_picture,
                linkedin_url, company, industry, skills, tags, updated_at
    `;

    const result = await pool.query(query, values);

    res.json({
      message: 'Profile updated successfully',
      user: result.rows[0],
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

export const uploadProfilePicture = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const profilePicturePath = `/uploads/profile-pictures/${req.file.filename}`;

    // Update user's profile picture in database
    const result = await pool.query(
      `UPDATE users SET profile_picture = $1 WHERE id = $2
       RETURNING id, email, first_name, last_name, profile_picture`,
      [profilePicturePath, userId]
    );

    res.json({
      message: 'Profile picture uploaded successfully',
      profile_picture: profilePicturePath,
      user: result.rows[0],
    });
  } catch (error) {
    console.error('Upload profile picture error:', error);
    res.status(500).json({ error: 'Failed to upload profile picture' });
  }
};

export const getEventContacts = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Return users who share at least one RSVP'd event with the current user
    const result = await pool.query(
      `SELECT DISTINCT u.id, u.first_name, u.last_name, u.profile_picture, u.company, u.industry
       FROM users u
       JOIN event_rsvps er ON er.user_id = u.id AND er.status = 'yes'
       WHERE u.id != $1
         AND er.event_id IN (
           SELECT event_id FROM event_rsvps WHERE user_id = $1 AND status = 'yes'
           UNION
           SELECT id FROM events WHERE created_by = $1
         )
       ORDER BY u.first_name, u.last_name`,
      [userId]
    );

    const onlineUserIds = getOnlineUsers();
    const contacts = result.rows.map((u) => ({
      ...u,
      is_online: onlineUserIds.includes(u.id),
    }));

    res.json({ contacts });
  } catch (error) {
    console.error('Get event contacts error:', error);
    res.status(500).json({ error: 'Failed to get event contacts' });
  }
};

export const searchUsers = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { query, skills, tags, company, industry, limit = 20, offset = 0 } = req.query;
    const currentUserId = req.user?.id;

    let searchQuery = `
      SELECT id, email, first_name, last_name, bio, profile_picture,
             linkedin_url, company, industry, skills, tags
      FROM users
      WHERE 1=1
    `;
    const values: any[] = [];
    let paramCount = 1;

    // Exclude current user from results
    if (currentUserId) {
      searchQuery += ` AND id != $${paramCount}`;
      values.push(currentUserId);
      paramCount++;
    }

    // Search by name or email
    if (query) {
      searchQuery += ` AND (
        first_name ILIKE $${paramCount} OR
        last_name ILIKE $${paramCount} OR
        email ILIKE $${paramCount}
      )`;
      values.push(`%${query}%`);
      paramCount++;
    }

    // Filter by skills
    if (skills) {
      const skillsArray = Array.isArray(skills) ? skills : [skills];
      searchQuery += ` AND skills && $${paramCount}`;
      values.push(skillsArray);
      paramCount++;
    }

    // Filter by tags
    if (tags) {
      const tagsArray = Array.isArray(tags) ? tags : [tags];
      searchQuery += ` AND tags && $${paramCount}`;
      values.push(tagsArray);
      paramCount++;
    }

    // Filter by company
    if (company) {
      searchQuery += ` AND company ILIKE $${paramCount}`;
      values.push(`%${company}%`);
      paramCount++;
    }

    // Filter by industry
    if (industry) {
      searchQuery += ` AND industry ILIKE $${paramCount}`;
      values.push(`%${industry}%`);
      paramCount++;
    }

    searchQuery += ` ORDER BY created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    values.push(parseInt(limit as string), parseInt(offset as string));

    const result = await pool.query(searchQuery, values);

    res.json({
      users: result.rows,
      count: result.rows.length,
    });
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ error: 'Failed to search users' });
  }
};
