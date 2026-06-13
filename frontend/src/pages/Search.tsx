import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { userService } from '../services/user';
import { conversationService } from '../services/conversation';
import type { User } from '../types/index';
import './Search.css';

const Search: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useState({
    query: '',
    company: '',
    industry: '',
  });
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [results, setResults] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchParams({ ...searchParams, [e.target.name]: e.target.value });
  };

  const addSkill = () => {
    if (skillInput.trim() && !selectedSkills.includes(skillInput.trim())) {
      setSelectedSkills([...selectedSkills, skillInput.trim()]);
      setSkillInput('');
    }
  };

  const removeSkill = (skill: string) => {
    setSelectedSkills(selectedSkills.filter((s) => s !== skill));
  };

  const addTag = () => {
    if (tagInput.trim() && !selectedTags.includes(tagInput.trim())) {
      setSelectedTags([...selectedTags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const removeTag = (tag: string) => {
    setSelectedTags(selectedTags.filter((t) => t !== tag));
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSearched(true);

    try {
      const params: any = {};
      if (searchParams.query) params.query = searchParams.query;
      if (searchParams.company) params.company = searchParams.company;
      if (searchParams.industry) params.industry = searchParams.industry;
      if (selectedSkills.length > 0) params.skills = selectedSkills;
      if (selectedTags.length > 0) params.tags = selectedTags;

      const users = await userService.searchUsers(params);
      setResults(users);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to search users');
    } finally {
      setLoading(false);
    }
  };

  const clearFilters = () => {
    setSearchParams({ query: '', company: '', industry: '' });
    setSelectedSkills([]);
    setSelectedTags([]);
    setResults([]);
    setSearched(false);
  };

  const handleStartChat = async (userId: string) => {
    try {
      await conversationService.createConversation([userId]);
      navigate('/messages');
    } catch (err: any) {
      console.error('Failed to start conversation:', err);
      setError(err.response?.data?.error || 'Failed to start conversation');
    }
  };

  return (
    <div className="search-page">
      <header className="search-header">
        <h1>Find People</h1>
        <button onClick={() => navigate('/dashboard')} className="btn-secondary">
          ← Back to Dashboard
        </button>
      </header>

      <div className="search-content">
        <div className="search-section">
          <form onSubmit={handleSearch} className="search-form">
            <div className="form-group">
              <label htmlFor="query">Search by Name or Email</label>
              <input
                id="query"
                name="query"
                type="text"
                value={searchParams.query}
                onChange={handleChange}
                placeholder="John Doe or john@example.com"
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="company">Company</label>
                <input
                  id="company"
                  name="company"
                  type="text"
                  value={searchParams.company}
                  onChange={handleChange}
                  placeholder="e.g., Google, Microsoft"
                />
              </div>

              <div className="form-group">
                <label htmlFor="industry">Industry</label>
                <input
                  id="industry"
                  name="industry"
                  type="text"
                  value={searchParams.industry}
                  onChange={handleChange}
                  placeholder="e.g., Technology, Healthcare"
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="skills">Filter by Skills</label>
              <div className="tag-input-container">
                <input
                  id="skills"
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
                  placeholder="Add skill and press Enter"
                />
                <button type="button" onClick={addSkill} className="btn-add">
                  Add
                </button>
              </div>
              <div className="tags-list">
                {selectedSkills.map((skill) => (
                  <span key={skill} className="tag">
                    {skill}
                    <button type="button" onClick={() => removeSkill(skill)}>×</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="tags">Filter by Tags/Interests</label>
              <div className="tag-input-container">
                <input
                  id="tags"
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                  placeholder="Add tag and press Enter"
                />
                <button type="button" onClick={addTag} className="btn-add">
                  Add
                </button>
              </div>
              <div className="tags-list">
                {selectedTags.map((tag) => (
                  <span key={tag} className="tag tag-highlight">
                    {tag}
                    <button type="button" onClick={() => removeTag(tag)}>×</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? 'Searching...' : '🔍 Search'}
              </button>
              <button type="button" onClick={clearFilters} className="btn-secondary">
                Clear Filters
              </button>
            </div>
          </form>
        </div>

        <div className="results-section">
          {error && <div className="error-message">{error}</div>}

          {searched && !loading && (
            <div className="results-header">
              <h2>Search Results</h2>
              <p>{results.length} {results.length === 1 ? 'person' : 'people'} found</p>
            </div>
          )}

          {results.length > 0 && (
            <div className="results-grid">
              {results.map((user) => (
                <div key={user.id} className="user-card">
                  <div className="user-card-header">
                    {user.profile_picture ? (
                      <img src={user.profile_picture} alt={`${user.first_name} ${user.last_name}`} className="user-avatar" />
                    ) : (
                      <div className="user-avatar-placeholder">
                        {user.first_name[0]}{user.last_name[0]}
                      </div>
                    )}
                    <div className="user-info">
                      <h3>{user.first_name} {user.last_name}</h3>
                      {user.company && <p className="user-company">🏢 {user.company}</p>}
                      {user.industry && <p className="user-industry">💼 {user.industry}</p>}
                    </div>
                  </div>

                  {user.bio && <p className="user-bio">{user.bio}</p>}

                  {user.skills && user.skills.length > 0 && (
                    <div className="user-skills">
                      <strong>Skills:</strong>
                      <div className="tags-display">
                        {user.skills.slice(0, 5).map((skill) => (
                          <span key={skill} className="tag-small">{skill}</span>
                        ))}
                        {user.skills.length > 5 && (
                          <span className="tag-small">+{user.skills.length - 5} more</span>
                        )}
                      </div>
                    </div>
                  )}

                  {user.tags && user.tags.length > 0 && (
                    <div className="user-tags">
                      <strong>Tags:</strong>
                      <div className="tags-display">
                        {user.tags.slice(0, 3).map((tag) => (
                          <span key={tag} className="tag-small tag-highlight">{tag}</span>
                        ))}
                        {user.tags.length > 3 && (
                          <span className="tag-small tag-highlight">+{user.tags.length - 3} more</span>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="user-card-footer">
                    {user.linkedin_url && (
                      <a href={user.linkedin_url} target="_blank" rel="noopener noreferrer" className="btn-link">
                        LinkedIn →
                      </a>
                    )}
                    <button className="btn-connect" onClick={() => handleStartChat(user.id)}>
                      💬 Message
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {searched && !loading && results.length === 0 && (
            <div className="no-results">
              <p>No users found matching your criteria.</p>
              <p>Try adjusting your filters or search terms.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Search;
