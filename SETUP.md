# Conference Networking Tool - Setup Guide

This guide will help you set up and run the Conference Networking Tool locally.

## Prerequisites

Make sure you have the following installed:
- **Node.js** (v18 or higher)
- **npm** or **yarn**
- **PostgreSQL** (v14 or higher)

## Step 1: Database Setup

### Create the Database

```bash
# Start PostgreSQL service (if not running)
# macOS with Homebrew:
brew services start postgresql

# Create the database
createdb conference_networking

# Or using psql:
psql postgres
CREATE DATABASE conference_networking;
\q
```

### Configure Database Credentials

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```

3. Edit `.env` and update the database credentials:
   ```env
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=conference_networking
   DB_USER=your_postgres_username
   DB_PASSWORD=your_postgres_password
   ```

### Run Database Migrations

```bash
npm run migrate
```

You should see:
```
✅ Database migrations completed successfully!
📊 Tables created:
   - users (with UUID, email, profile fields)
   - connections (for user relationships)
   - messages (for direct messaging)
```

## Step 2: LinkedIn OAuth Setup (Optional but Recommended)

To enable LinkedIn OAuth login:

1. Go to [LinkedIn Developers](https://www.linkedin.com/developers/)
2. Create a new app
3. Add OAuth 2.0 redirect URL: `http://localhost:5000/auth/linkedin/callback`
4. Copy your Client ID and Client Secret
5. Update your backend `.env` file:
   ```env
   LINKEDIN_CLIENT_ID=your_client_id_here
   LINKEDIN_CLIENT_SECRET=your_client_secret_here
   LINKEDIN_CALLBACK_URL=http://localhost:5000/auth/linkedin/callback
   ```

**Note**: If you skip this step, you can still use traditional email/password authentication.

## Step 3: Backend Setup

The dependencies are already installed. Just start the server:

```bash
cd backend
npm run dev
```

You should see:
```
🚀 Server is running on port 5000
📝 Environment: development
✓ Database connected
```

The backend API will be available at `http://localhost:5000`.

### Test the Backend

Open your browser or use curl:
```bash
curl http://localhost:5000/health
```

Expected response:
```json
{"status":"ok","message":"Conference Networking API is running"}
```

## Step 4: Frontend Setup

1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

You should see:
```
  VITE v5.x.x  ready in xxx ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

4. Open your browser and navigate to `http://localhost:5173/`

## Step 5: Create Your First Account

1. Click "Sign up" on the login page
2. Fill in your details:
   - First Name & Last Name
   - Email & Password (min 8 characters)
   - Bio (optional)
   - LinkedIn Profile URL (optional)
   - Skills (e.g., "JavaScript", "React", "Node.js")
   - Tags (e.g., "looking for mentors", "hiring", "speaker")

3. Click "Create Account"

You'll be redirected to your dashboard!

## Features Available

### ✅ Current Features

- **User Registration**: Create account with email/password
- **LinkedIn OAuth**: Login with LinkedIn (if configured)
- **Profile Management**:
  - Edit profile information
  - Upload profile picture
  - Add skills and tags
  - Link LinkedIn profile
- **Dashboard**: View your profile summary
- **Authentication**: Secure JWT-based authentication

### 🚧 Coming Soon

- Real-time messaging between users
- User search and filtering
- Connection requests
- Event-specific networking rooms
- QR code-based connection exchanges
- Smart matching recommendations

## Project Structure

```
conference-networking-tool/
├── backend/              # Express API server
│   ├── src/
│   │   ├── config/      # Database & Passport config
│   │   ├── controllers/ # Request handlers
│   │   ├── middleware/  # Auth & upload middleware
│   │   ├── routes/      # API routes
│   │   ├── services/    # Business logic
│   │   ├── types/       # TypeScript types
│   │   └── utils/       # Helper functions
│   └── package.json
├── frontend/            # React application
│   ├── src/
│   │   ├── components/  # Reusable components
│   │   ├── context/     # React Context (Auth)
│   │   ├── pages/       # Page components
│   │   ├── services/    # API calls
│   │   ├── types/       # TypeScript types
│   │   └── utils/       # Helper functions
│   └── package.json
└── uploads/             # User uploaded files

```

## API Endpoints

### Authentication
- `POST /auth/signup` - Create new account
- `POST /auth/login` - Login with email/password
- `GET /auth/linkedin` - Initiate LinkedIn OAuth
- `GET /auth/linkedin/callback` - LinkedIn OAuth callback
- `GET /auth/me` - Get current user (requires auth)

### User Profile
- `GET /api/users/:userId` - Get user profile
- `PUT /api/users/profile` - Update own profile (requires auth)
- `POST /api/users/profile/picture` - Upload profile picture (requires auth)
- `GET /api/users/search` - Search users (requires auth)

## Troubleshooting

### Database Connection Issues

If you see "Database connection error":
1. Check PostgreSQL is running: `pg_isready`
2. Verify credentials in backend `.env`
3. Ensure database exists: `psql -l | grep conference_networking`

### Port Already in Use

If port 5000 or 5173 is already in use:
- Backend: Change `PORT` in backend `.env`
- Frontend: Vite will automatically try the next available port

### LinkedIn OAuth Not Working

Common issues:
1. Make sure redirect URL in LinkedIn app matches exactly: `http://localhost:5000/auth/linkedin/callback`
2. Check client ID and secret are correct in `.env`
3. Ensure your app is in development mode on LinkedIn

### Module Not Found Errors

If you see missing module errors:
```bash
# Backend
cd backend && npm install

# Frontend
cd frontend && npm install
```

## Development Tips

### Hot Reload

Both frontend and backend support hot reload:
- **Backend**: Using `tsx watch` - changes auto-reload
- **Frontend**: Using Vite - instant HMR (Hot Module Replacement)

### Debugging

Backend logs are displayed in the terminal. Look for:
- `✓ Database connected` - Database is ready
- Request logs (via Morgan) - API calls being made
- Error stack traces - For debugging issues

### Reset Database

To start fresh:
```bash
dropdb conference_networking
createdb conference_networking
cd backend && npm run migrate
```

## Next Steps

1. Explore the codebase
2. Try creating multiple user accounts
3. Test profile editing and image uploads
4. Review the API endpoints with a tool like Postman
5. Start building additional features!

## Need Help?

- Check the main [README.md](./README.md) for more information
- Review the code comments in the source files
- Check API responses for detailed error messages

Happy networking! 🚀
