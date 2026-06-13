import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { userService } from '../services/user';
import './Profile.css';

const Profile: React.FC = () => {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [formData, setFormData] = useState({
    first_name: user?.first_name || '',
    last_name: user?.last_name || '',
    bio: user?.bio || '',
    linkedin_url: user?.linkedin_url || '',
    company: user?.company || '',
    industry: user?.industry || '',
  });

  const [skills, setSkills] = useState<string[]>(user?.skills || []);
  const [tags, setTags] = useState<string[]>(user?.tags || []);
  const [skillInput, setSkillInput] = useState('');
  const [tagInput, setTagInput] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const addSkill = () => {
    if (skillInput.trim() && !skills.includes(skillInput.trim())) {
      setSkills([...skills, skillInput.trim()]);
      setSkillInput('');
    }
  };

  const removeSkill = (skill: string) => {
    setSkills(skills.filter((s) => s !== skill));
  };

  const addTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags([...tags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const removeTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError('');

    try {
      const profilePicture = await userService.uploadProfilePicture(file);
      if (user) {
        updateUser({ ...user, profile_picture: profilePicture });
        setSuccess('Profile picture updated successfully!');
        setTimeout(() => setSuccess(''), 3000);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to upload profile picture');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const updatedUser = await userService.updateProfile({
        ...formData,
        skills,
        tags,
      });
      updateUser(updatedUser);
      setSuccess('Profile updated successfully!');
      setEditing(false);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="profile-page">
      <header className="profile-header">
        <h1>My Profile</h1>
        <button onClick={() => navigate('/dashboard')} className="btn-secondary">
          ← Back to Dashboard
        </button>
      </header>

      <div className="profile-content">
        {error && <div className="error-message">{error}</div>}
        {success && <div className="success-message">{success}</div>}

        <div className="profile-card">
          <div className="profile-picture-section">
            {user?.profile_picture ? (
              <img src={user.profile_picture} alt="Profile" className="profile-picture" />
            ) : (
              <div className="profile-picture-placeholder">
                {user?.first_name[0]}{user?.last_name[0]}
              </div>
            )}
            <label htmlFor="profile-picture-input" className="upload-btn">
              {loading ? 'Uploading...' : 'Change Picture'}
            </label>
            <input
              id="profile-picture-input"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              style={{ display: 'none' }}
              disabled={loading}
            />
          </div>

          {!editing ? (
            <div className="profile-view">
              <div className="profile-info-section">
                <h2>{user?.first_name} {user?.last_name}</h2>
                <p className="email">{user?.email}</p>
                {user?.company && <p className="company">🏢 {user.company}</p>}
                {user?.industry && <p className="industry">💼 {user.industry}</p>}
                {user?.bio && <p className="bio">{user.bio}</p>}
                {user?.linkedin_url && (
                  <a href={user.linkedin_url} target="_blank" rel="noopener noreferrer" className="linkedin-link">
                    View LinkedIn Profile →
                  </a>
                )}
              </div>

              <div className="info-section">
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

              <div className="info-section">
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

              <button onClick={() => setEditing(true)} className="btn-primary">
                Edit Profile
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="profile-edit">
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="first_name">First Name</label>
                  <input
                    id="first_name"
                    name="first_name"
                    type="text"
                    value={formData.first_name}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="last_name">Last Name</label>
                  <input
                    id="last_name"
                    name="last_name"
                    type="text"
                    value={formData.last_name}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="bio">Bio</label>
                <textarea
                  id="bio"
                  name="bio"
                  value={formData.bio}
                  onChange={handleChange}
                  rows={4}
                  placeholder="Tell us about yourself..."
                />
              </div>

              <div className="form-group">
                <label htmlFor="linkedin_url">LinkedIn Profile URL</label>
                <input
                  id="linkedin_url"
                  name="linkedin_url"
                  type="url"
                  value={formData.linkedin_url}
                  onChange={handleChange}
                  placeholder="https://www.linkedin.com/in/yourprofile"
                />
              </div>

              <div className="form-group">
                <label htmlFor="company">Company</label>
                <input
                  id="company"
                  name="company"
                  type="text"
                  value={formData.company}
                  onChange={handleChange}
                  placeholder="Your current company"
                />
              </div>

              <div className="form-group">
                <label htmlFor="industry">Industry</label>
                <input
                  id="industry"
                  name="industry"
                  type="text"
                  value={formData.industry}
                  onChange={handleChange}
                  placeholder="e.g., Technology, Healthcare, Finance"
                />
              </div>

              <div className="form-group">
                <label htmlFor="skills">Skills</label>
                <div className="tag-input-container">
                  <input
                    id="skills"
                    type="text"
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
                    placeholder="Add a skill and press Enter"
                  />
                  <button type="button" onClick={addSkill} className="btn-add">
                    Add
                  </button>
                </div>
                <div className="tags-list">
                  {skills.map((skill) => (
                    <span key={skill} className="tag">
                      {skill}
                      <button type="button" onClick={() => removeSkill(skill)}>×</button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="tags">Tags</label>
                <div className="tag-input-container">
                  <input
                    id="tags"
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                    placeholder="Add a tag and press Enter"
                  />
                  <button type="button" onClick={addTag} className="btn-add">
                    Add
                  </button>
                </div>
                <div className="tags-list">
                  {tags.map((tag) => (
                    <span key={tag} className="tag">
                      {tag}
                      <button type="button" onClick={() => removeTag(tag)}>×</button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="btn-secondary"
                  disabled={loading}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default Profile;
