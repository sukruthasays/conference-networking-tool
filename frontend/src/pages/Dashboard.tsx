import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import './Dashboard.css';

const Dashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>Conference Networking Tool</h1>
        <div className="header-actions">
          <button onClick={() => navigate('/profile')} className="btn-secondary">
            My Profile
          </button>
          <button onClick={handleLogout} className="btn-logout">
            Logout
          </button>
        </div>
      </header>

      <div className="dashboard-content">
        <div className="welcome-section">
          <h2>Welcome, {user?.first_name}!</h2>
          <p>Connect with fellow attendees and grow your network</p>
        </div>

        <div className="dashboard-grid">
          <div className="card">
            <h3>Your Profile</h3>
            <div className="profile-preview">
              {user?.profile_picture ? (
                <img src={user.profile_picture} alt="Profile" className="profile-pic" />
              ) : (
                <div className="profile-pic-placeholder">
                  {user?.first_name[0]}{user?.last_name[0]}
                </div>
              )}
              <div className="profile-info">
                <h4>{user?.first_name} {user?.last_name}</h4>
                <p>{user?.email}</p>
                {user?.bio && <p className="bio">{user.bio}</p>}
              </div>
            </div>
            <button onClick={() => navigate('/profile')} className="btn-link">
              Edit Profile →
            </button>
          </div>

          <div className="card">
            <h3>Skills</h3>
            {user?.skills && user.skills.length > 0 ? (
              <div className="tags-display">
                {user.skills.map((skill) => (
                  <span key={skill} className="tag-item">{skill}</span>
                ))}
              </div>
            ) : (
              <p className="empty-state">No skills added yet</p>
            )}
          </div>

          <div className="card">
            <h3>Tags</h3>
            {user?.tags && user.tags.length > 0 ? (
              <div className="tags-display">
                {user.tags.map((tag) => (
                  <span key={tag} className="tag-item tag-highlight">{tag}</span>
                ))}
              </div>
            ) : (
              <p className="empty-state">No tags added yet</p>
            )}
          </div>

          <div className="card">
            <h3>Quick Actions</h3>
            <div className="action-list">
              <button className="action-item" onClick={() => navigate('/search')}>
                🔍 Search for People
              </button>
              <button className="action-item" onClick={() => navigate('/messages')}>
                💬 Messages
              </button>
              <button className="action-item" onClick={() => navigate('/events')}>
                📅 Upcoming Events
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
