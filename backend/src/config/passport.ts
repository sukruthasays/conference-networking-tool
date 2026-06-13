import passport from 'passport';
import { Strategy as LinkedInStrategy } from 'passport-linkedin-oauth2';
import { Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';
import { JWTPayload, LinkedInProfile } from '../types';
import pool from './database';

// JWT Strategy for protected routes
const jwtOptions = {
  jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
  secretOrKey: process.env.JWT_SECRET || 'your-secret-key',
};

passport.use(
  new JwtStrategy(jwtOptions, async (payload: JWTPayload, done) => {
    try {
      const result = await pool.query(
        'SELECT id, email, first_name, last_name FROM users WHERE id = $1',
        [payload.id]
      );

      if (result.rows.length === 0) {
        return done(null, false);
      }

      return done(null, result.rows[0]);
    } catch (error) {
      return done(error, false);
    }
  })
);

// LinkedIn OAuth Strategy (only if credentials are provided)
if (process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET) {
  passport.use(
    new LinkedInStrategy(
      {
        clientID: process.env.LINKEDIN_CLIENT_ID,
        clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
        callbackURL: process.env.LINKEDIN_CALLBACK_URL || 'http://localhost:5000/auth/linkedin/callback',
        scope: ['r_emailaddress', 'r_liteprofile'],
      },
    async (
      _accessToken: string,
      _refreshToken: string,
      profile: LinkedInProfile,
      done: (error: any, user?: any) => void
    ) => {
      try {
        const email = profile.emails[0].value;
        const linkedinId = profile.id;

        // Check if user already exists
        const existingUser = await pool.query(
          'SELECT * FROM users WHERE linkedin_id = $1 OR email = $2',
          [linkedinId, email]
        );

        if (existingUser.rows.length > 0) {
          // User exists, update LinkedIn info if needed
          const user = existingUser.rows[0];
          if (!user.linkedin_id) {
            await pool.query(
              'UPDATE users SET linkedin_id = $1, linkedin_url = $2 WHERE id = $3',
              [linkedinId, `https://www.linkedin.com/in/${profile._json.vanityName || linkedinId}`, user.id]
            );
          }
          return done(null, user);
        }

        // Create new user
        const newUser = await pool.query(
          `INSERT INTO users (email, linkedin_id, first_name, last_name, linkedin_url, skills, tags)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [
            email,
            linkedinId,
            profile.name.givenName,
            profile.name.familyName,
            `https://www.linkedin.com/in/${profile._json.vanityName || linkedinId}`,
            [],
            [],
          ]
        );

        return done(null, newUser.rows[0]);
      } catch (error) {
        return done(error);
      }
    }
    )
  );
} else {
  console.log('⚠️  LinkedIn OAuth not configured - email/password authentication only');
}

export default passport;
