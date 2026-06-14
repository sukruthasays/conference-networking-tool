import passport from 'passport';
import OAuth2Strategy from 'passport-oauth2';
import { Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';
import axios from 'axios';
import { JWTPayload } from '../types';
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

// LinkedIn OAuth Strategy using OpenID Connect (only if credentials are provided)
if (process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET) {
  passport.use(
    'linkedin',
    new OAuth2Strategy(
      {
        authorizationURL: 'https://www.linkedin.com/oauth/v2/authorization',
        tokenURL: 'https://www.linkedin.com/oauth/v2/accessToken',
        clientID: process.env.LINKEDIN_CLIENT_ID,
        clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
        callbackURL: process.env.LINKEDIN_CALLBACK_URL || 'http://localhost:5001/auth/linkedin/callback',
        scope: ['openid', 'profile', 'email'],
        state: true,
      },
      async (
        accessToken: string,
        _refreshToken: string,
        _params: object,
        _profile: Express.User,
        done: (err: Error | null, user?: Express.User | false) => void
      ) => {
        try {
          // Fetch profile from LinkedIn OpenID Connect userinfo endpoint
          const { data } = await axios.get('https://api.linkedin.com/v2/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` },
          });

          const email: string = data.email;
          const linkedinId: string = data.sub;
          const firstName: string = data.given_name || '';
          const lastName: string = data.family_name || '';

          // Check if user already exists
          const existingUser = await pool.query(
            'SELECT * FROM users WHERE linkedin_id = $1 OR email = $2',
            [linkedinId, email]
          );

          if (existingUser.rows.length > 0) {
            const user = existingUser.rows[0];
            if (!user.linkedin_id) {
              await pool.query(
                'UPDATE users SET linkedin_id = $1 WHERE id = $2',
                [linkedinId, user.id]
              );
            }
            return done(null, user);
          }

          // Create new user
          const newUser = await pool.query(
            `INSERT INTO users (email, linkedin_id, first_name, last_name, skills, tags)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [email, linkedinId, firstName, lastName, [], []]
          );

          return done(null, newUser.rows[0]);
        } catch (error) {
          return done(error as Error);
        }
      }
    )
  );
} else {
  console.log('⚠️  LinkedIn OAuth not configured - email/password authentication only');
}

// Required by passport.session() even though we use JWT for API auth
passport.serializeUser((user: Express.User, done) => done(null, user));
passport.deserializeUser((user: Express.User, done) => done(null, user));

export default passport;
