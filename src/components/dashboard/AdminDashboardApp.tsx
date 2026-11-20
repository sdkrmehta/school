import React, { useState, useEffect } from 'react';

interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
}

interface AdminDashboardProps {
  user: AdminUser;
  stats: {
    admissionCount: number;
    newAdmissionCount: number;
    contactCount: number;
    facilityCount: number;
    routeCount: number;
    newsCount: number;
    docCount: number;
  };
}

export default function AdminDashboardApp({ user, stats }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<'admissions' | 'contact' | 'facility' | 'routes' | 'news' | 'documents'>('admissions');
  const [loading, setLoading] = useState(false);
  const [dataList, setDataList] = useState<any[]>([]);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [message, setMessage] = useState('');

  // Load data based on active tab
  useEffect(() => {
    fetchTabData();
  }, [activeTab, filterStatus]);

  const fetchTabData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'admissions') {
        const res = await fetch(`/api/admin/enquiries?type=admission&status=${filterStatus}`);
        const json = await res.json();
        setDataList(json.data || []);
      } else if (activeTab === 'contact') {
        const res = await fetch(`/api/admin/enquiries?type=contact&status=${filterStatus}`);
        const json = await res.json();
        setDataList(json.data || []);
      } else if (activeTab === 'facility') {
        const res = await fetch(`/api/admin/enquiries?type=facility&status=${filterStatus}`);
        const json = await res.json();
        setDataList(json.data || []);
      } else if (activeTab === 'routes') {
        const res = await fetch('/api/admin/routes');
        const json = await res.json();
        setDataList(json.data || []);
      } else if (activeTab === 'news') {
        const res = await fetch('/api/admin/news?type=news');
        const json = await res.json();
        setDataList(json.data || []);
      } else if (activeTab === 'documents') {
        const res = await fetch('/api/admin/documents');
        const json = await res.json();
        setDataList(json.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (id: string, type: string, newStatus: string) => {
    try {
      const res = await fetch('/api/admin/enquiries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, type, status: newStatus }),
      });
      if (res.ok) {
        setMessage('Status updated successfully.');
        fetchTabData();
        setTimeout(() => setMessage(''), 3000);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/admin/login';
  };

  return (
    <div className="admin-container">
      {/* Top Bar */}
      <header className="admin-header">
        <div className="admin-brand">
          <img src="/images/branding/logo.png" alt="Logo" width="40" height="40" />
          <div>
            <h3>S.B. Public School</h3>
            <span>Administrative Management Portal</span>
          </div>
        </div>

        <div className="admin-user-info">
          <div className="user-badge">
            <strong>{user.fullName}</strong>
            <span>{user.email} &bull; <em style={{ textTransform: 'uppercase', fontStyle: 'normal' }}>{user.role}</em></span>
          </div>
          <button className="btn btn-outline btn-sm" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      {/* Metrics Row */}
      <section className="metrics-grid">
        <div className="metric-card" onClick={() => { setActiveTab('admissions'); setFilterStatus('NEW'); }}>
          <div className="metric-label">New Enquiries</div>
          <div className="metric-val" style={{ color: '#B5122B' }}>{stats.newAdmissionCount}</div>
          <div className="metric-sub">Total {stats.admissionCount} applications</div>
        </div>

        <div className="metric-card" onClick={() => setActiveTab('contact')}>
          <div className="metric-label">General Contact Messages</div>
          <div className="metric-val">{stats.contactCount}</div>
          <div className="metric-sub">Messages from website</div>
        </div>

        <div className="metric-card" onClick={() => setActiveTab('facility')}>
          <div className="metric-label">Hostel &amp; Transport Enquiries</div>
          <div className="metric-val">{stats.facilityCount}</div>
          <div className="metric-sub">Boarding &amp; bus coverage queries</div>
        </div>

        <div className="metric-card" onClick={() => setActiveTab('routes')}>
          <div className="metric-label">Active Bus Routes</div>
          <div className="metric-val">{stats.routeCount}</div>
          <div className="metric-sub">Routes with pickup stops</div>
        </div>
      </section>

      {/* Navigation Tabs */}
      <nav className="admin-tabs" role="tablist">
        <button
          className={`tab-btn ${activeTab === 'admissions' ? 'active' : ''}`}
          onClick={() => setActiveTab('admissions')}
        >
          Admission Enquiries ({stats.admissionCount})
        </button>
        <button
          className={`tab-btn ${activeTab === 'facility' ? 'active' : ''}`}
          onClick={() => setActiveTab('facility')}
        >
          Hostel &amp; Transport ({stats.facilityCount})
        </button>
        <button
          className={`tab-btn ${activeTab === 'contact' ? 'active' : ''}`}
          onClick={() => setActiveTab('contact')}
        >
          General Messages ({stats.contactCount})
        </button>
        <button
          className={`tab-btn ${activeTab === 'routes' ? 'active' : ''}`}
          onClick={() => setActiveTab('routes')}
        >
          Bus Routes &amp; Stops ({stats.routeCount})
        </button>
        <button
          className={`tab-btn ${activeTab === 'news' ? 'active' : ''}`}
          onClick={() => setActiveTab('news')}
        >
          News &amp; Notices ({stats.newsCount})
        </button>
        <button
          className={`tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
          onClick={() => setActiveTab('documents')}
        >
          Public Documents ({stats.docCount})
        </button>
      </nav>

      {message && <div className="admin-flash">{message}</div>}

      {/* Content Area */}
      <main className="admin-content-box">
        {loading ? (
          <div className="loading-state">Loading dashboard records...</div>
        ) : (
          <>
            {/* 1. ADMISSION ENQUIRIES */}
            {activeTab === 'admissions' && (
              <div>
                <div className="content-toolbar">
                  <h4>Student Admission Applications</h4>
                  <div className="filter-group">
                    <label>Filter Status: </label>
                    <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                      <option value="ALL">All Statuses</option>
                      <option value="NEW">New</option>
                      <option value="CONTACTED">Contacted</option>
                      <option value="IN_REVIEW">In Review</option>
                      <option value="ENROLLED">Enrolled</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </div>
                </div>

                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Student Name</th>
                        <th>Grade</th>
                        <th>Parent / Guardian</th>
                        <th>Contact</th>
                        <th>Hostel / Bus</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dataList.length === 0 ? (
                        <tr><td colSpan={8} style={{ textAlign: 'center', padding: '2rem' }}>No enquiries found.</td></tr>
                      ) : (
                        dataList.map((item) => (
                          <tr key={item.id}>
                            <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                            <td><strong>{item.studentName}</strong></td>
                            <td><span className="badge badge-primary">{item.applyingForGrade}</span></td>
                            <td>{item.parentName} ({item.relationship})</td>
                            <td>
                              <a href={`tel:${item.phone}`}>{item.phone}</a><br/>
                              <small style={{ color: '#64748B' }}>{item.email}</small>
                            </td>
                            <td>
                              {item.isHostelRequired && <span className="tag-pill tag-hostel">Hostel</span>}
                              {item.isTransportRequired && <span className="tag-pill tag-bus">Bus</span>}
                              {!item.isHostelRequired && !item.isTransportRequired && <span style={{ color: '#94A3B8' }}>Day Scholar</span>}
                            </td>
                            <td>
                              <select
                                value={item.status}
                                onChange={(e) => handleStatusChange(item.id, 'admission', e.target.value)}
                                className={`status-select status-${item.status.toLowerCase()}`}
                              >
                                <option value="NEW">NEW</option>
                                <option value="CONTACTED">CONTACTED</option>
                                <option value="IN_REVIEW">IN_REVIEW</option>
                                <option value="ENROLLED">ENROLLED</option>
                                <option value="CLOSED">CLOSED</option>
                              </select>
                            </td>
                            <td>
                              {item.comments && (
                                <button
                                  className="btn-link"
                                  onClick={() => alert(`Comments from ${item.parentName}:\n\n${item.comments}`)}
                                  title="View Parent Notes"
                                >
                                  View Notes
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 2. FACILITY ENQUIRIES */}
            {activeTab === 'facility' && (
              <div>
                <div className="content-toolbar">
                  <h4>Hostel &amp; Transport Special Enquiries</h4>
                </div>

                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Student</th>
                        <th>Grade</th>
                        <th>Parent</th>
                        <th>Phone</th>
                        <th>Requirements / Locality</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dataList.length === 0 ? (
                        <tr><td colSpan={8} style={{ textAlign: 'center', padding: '2rem' }}>No facility enquiries yet.</td></tr>
                      ) : (
                        dataList.map((item) => (
                          <tr key={item.id}>
                            <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                            <td>
                              <span className={`tag-pill ${item.facilityType === 'HOSTEL' ? 'tag-hostel' : 'tag-bus'}`}>
                                {item.facilityType}
                              </span>
                            </td>
                            <td><strong>{item.studentName}</strong></td>
                            <td>{item.grade}</td>
                            <td>{item.parentName}</td>
                            <td><a href={`tel:${item.phone}`}>{item.phone}</a></td>
                            <td style={{ maxWidth: '280px' }}>{item.details}</td>
                            <td>
                              <select
                                value={item.status}
                                onChange={(e) => handleStatusChange(item.id, 'facility', e.target.value)}
                                className="status-select"
                              >
                                <option value="NEW">NEW</option>
                                <option value="CONTACTED">CONTACTED</option>
                                <option value="RESOLVED">RESOLVED</option>
                              </select>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 3. CONTACT MESSAGES */}
            {activeTab === 'contact' && (
              <div>
                <div className="content-toolbar">
                  <h4>General Inquiries from Website Contact Form</h4>
                </div>

                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Sender Name</th>
                        <th>Subject</th>
                        <th>Contact</th>
                        <th>Message</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dataList.length === 0 ? (
                        <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2rem' }}>No messages found.</td></tr>
                      ) : (
                        dataList.map((item) => (
                          <tr key={item.id}>
                            <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                            <td><strong>{item.fullName}</strong></td>
                            <td>{item.subject}</td>
                            <td>
                              <a href={`tel:${item.phone}`}>{item.phone}</a><br/>
                              <small>{item.email}</small>
                            </td>
                            <td style={{ maxWidth: '300px' }}>{item.message}</td>
                            <td>
                              <select
                                value={item.status}
                                onChange={(e) => handleStatusChange(item.id, 'contact', e.target.value)}
                                className="status-select"
                              >
                                <option value="NEW">NEW</option>
                                <option value="READ">READ</option>
                                <option value="REPLIED">REPLIED</option>
                              </select>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 4. BUS ROUTES */}
            {activeTab === 'routes' && (
              <div>
                <div className="content-toolbar">
                  <h4>School Transportation Bus Routes</h4>
                </div>

                <div className="routes-list">
                  {dataList.map((route) => (
                    <div key={route.id} className="route-admin-card">
                      <div className="route-header">
                        <div>
                          <span className="route-num">{route.routeNumber}</span>
                          <h3>{route.routeName}</h3>
                        </div>
                        <span className={`status-pill ${route.isActive ? 'active' : 'inactive'}`}>
                          {route.isActive ? 'Active Bus Route' : 'Inactive'}
                        </span>
                      </div>
                      <p>{route.description}</p>
                      <div className="route-meta">
                        <span><strong>Vehicle:</strong> {route.vehicleNumber || 'Unassigned'}</span>
                        <span><strong>Driver:</strong> {route.driverName || 'Contact Office'}</span>
                        <span><strong>Driver Phone:</strong> {route.driverPhone || 'Office Helpline'}</span>
                        <span><strong>Capacity:</strong> {route.capacity} Seats</span>
                      </div>

                      {route.stops && route.stops.length > 0 && (
                        <div className="stops-table-box">
                          <h5>Designated Stops &amp; Timings:</h5>
                          <table className="mini-table">
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Stop Name</th>
                                <th>Pickup Time</th>
                                <th>Drop Time</th>
                                <th>Landmark</th>
                              </tr>
                            </thead>
                            <tbody>
                              {route.stops.map((s: any, idx: number) => (
                                <tr key={s.id}>
                                  <td>{idx + 1}</td>
                                  <td><strong>{s.stopName}</strong></td>
                                  <td>{s.pickupTime || '--'}</td>
                                  <td>{s.dropTime || '--'}</td>
                                  <td>{s.landmark || '--'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 5. NEWS & NOTICES */}
            {activeTab === 'news' && (
              <div>
                <div className="content-toolbar">
                  <h4>Published News &amp; Articles</h4>
                </div>

                <div className="news-admin-list">
                  {dataList.map((item) => (
                    <div key={item.id} className="news-admin-item">
                      <div className="news-head">
                        <h4>{item.title}</h4>
                        <span className="badge badge-primary">{item.category}</span>
                      </div>
                      <p>{item.summary}</p>
                      <div className="news-foot">
                        <small>Published: {new Date(item.createdAt).toLocaleDateString()}</small>
                        <span className={`status-pill ${item.isPublished ? 'active' : 'inactive'}`}>
                          {item.isPublished ? 'Published on Site' : 'Draft'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 6. PUBLIC DOCUMENTS */}
            {activeTab === 'documents' && (
              <div>
                <div className="content-toolbar">
                  <h4>Mandatory Public Disclosure Document Verification</h4>
                </div>

                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Document Title</th>
                        <th>Issuing Authority</th>
                        <th>Document Ref No.</th>
                        <th>Verification Status</th>
                        <th>Visibility</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dataList.map((doc) => (
                        <tr key={doc.id}>
                          <td><code>{doc.category}</code></td>
                          <td><strong>{doc.title}</strong></td>
                          <td>{doc.issuingAuthority || 'School Management'}</td>
                          <td>{doc.documentNumber || 'Pending'}</td>
                          <td>
                            <span className={`status-pill ${doc.isVerified ? 'active' : 'inactive'}`}>
                              {doc.isVerified ? 'Verified Official' : 'Pending Verification'}
                            </span>
                          </td>
                          <td>
                            <span className={`status-pill ${doc.isPublished ? 'active' : 'inactive'}`}>
                              {doc.isPublished ? 'Public' : 'Hidden'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <style>{`
        .admin-container {
          max-width: 1300px;
          margin: 0 auto;
          padding: 1.5rem;
          font-family: var(--font-body);
        }
        .admin-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 1.25rem 1.5rem;
          background: #16213E;
          color: #FFFFFF;
          border-radius: var(--radius-lg);
          margin-bottom: 1.5rem;
          box-shadow: var(--shadow-sm);
        }
        .admin-brand {
          display: flex;
          align-items: center;
          gap: 1rem;
        }
        .admin-brand h3 {
          margin: 0;
          font-size: 1.15rem;
          color: #FFFFFF;
        }
        .admin-brand span {
          font-size: 0.78rem;
          color: rgba(255, 255, 255, 0.7);
        }
        .admin-user-info {
          display: flex;
          align-items: center;
          gap: 1.25rem;
        }
        .user-badge {
          text-align: right;
        }
        .user-badge strong {
          display: block;
          font-size: 0.88rem;
        }
        .user-badge span {
          font-size: 0.75rem;
          color: rgba(255, 255, 255, 0.65);
        }
        .metrics-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 1.25rem;
          margin-bottom: 1.5rem;
        }
        .metric-card {
          background: #FFFFFF;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-md);
          padding: 1.25rem;
          cursor: pointer;
          transition: transform 0.2s, box-shadow 0.2s;
        }
        .metric-card:hover {
          transform: translateY(-2px);
          box-shadow: var(--shadow-md);
        }
        .metric-label {
          font-size: 0.78rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--color-text-secondary);
        }
        .metric-val {
          font-size: 2.2rem;
          font-weight: 800;
          color: var(--color-primary);
          margin: 0.2rem 0;
          font-family: var(--font-heading);
        }
        .metric-sub {
          font-size: 0.75rem;
          color: var(--color-text-muted);
        }
        .admin-tabs {
          display: flex;
          gap: 0.5rem;
          overflow-x: auto;
          border-bottom: 2px solid var(--color-border);
          margin-bottom: 1.5rem;
        }
        .tab-btn {
          padding: 0.75rem 1.25rem;
          background: none;
          border: none;
          font-family: var(--font-heading);
          font-size: 0.88rem;
          font-weight: 600;
          color: var(--color-text-secondary);
          cursor: pointer;
          border-bottom: 3px solid transparent;
          margin-bottom: -2px;
          white-space: nowrap;
          transition: all 0.2s;
        }
        .tab-btn:hover {
          color: var(--color-primary);
        }
        .tab-btn.active {
          color: var(--color-crimson);
          border-bottom-color: var(--color-crimson);
        }
        .admin-flash {
          background: #ECFDF5;
          color: #065F46;
          border: 1px solid #A7F3D0;
          padding: 0.75rem 1.25rem;
          border-radius: var(--radius-md);
          margin-bottom: 1rem;
          font-weight: 600;
          font-size: 0.88rem;
        }
        .admin-content-box {
          background: #FFFFFF;
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: 1.75rem;
          box-shadow: var(--shadow-sm);
        }
        .content-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 1.25rem;
        }
        .content-toolbar h4 {
          font-size: 1.15rem;
          color: var(--color-primary);
          margin: 0;
        }
        .filter-group {
          font-size: 0.85rem;
        }
        .filter-group select {
          padding: 4px 8px;
          border-radius: 4px;
          border: 1px solid var(--color-border);
        }
        .table-responsive {
          overflow-x: auto;
        }
        .admin-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.85rem;
        }
        .admin-table th {
          background: var(--color-warm-bg);
          text-align: left;
          padding: 0.75rem 1rem;
          font-weight: 700;
          color: var(--color-primary);
          border-bottom: 2px solid var(--color-border);
        }
        .admin-table td {
          padding: 0.75rem 1rem;
          border-bottom: 1px solid var(--color-border-light);
          vertical-align: middle;
        }
        .tag-pill {
          display: inline-block;
          font-size: 0.7rem;
          font-weight: 700;
          padding: 2px 6px;
          border-radius: 4px;
          margin-right: 4px;
        }
        .tag-hostel { background: #FEF3C7; color: #92400E; }
        .tag-bus { background: #DBEAFE; color: #1E40AF; }
        .status-select {
          font-size: 0.78rem;
          padding: 3px 6px;
          border-radius: 4px;
          border: 1px solid var(--color-border);
          font-weight: 600;
        }
        .status-new { color: #DC2626; border-color: #F87171; background: #FEF2F2; }
        .status-contacted { color: #D97706; background: #FFFBEB; }
        .status-in_review { color: #2563EB; background: #EFF6FF; }
        .status-enrolled { color: #059669; background: #ECFDF5; }
        .status-closed { color: #64748B; background: #F1F5F9; }
        .btn-link {
          background: none;
          border: none;
          color: var(--color-crimson);
          text-decoration: underline;
          cursor: pointer;
          font-size: 0.82rem;
        }
        .status-pill {
          display: inline-block;
          font-size: 0.72rem;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: var(--radius-full);
        }
        .status-pill.active { background: #ECFDF5; color: #059669; }
        .status-pill.inactive { background: #FEF2F2; color: #DC2626; }
        .route-admin-card {
          border: 1px solid var(--color-border-light);
          border-radius: var(--radius-md);
          padding: 1.25rem;
          margin-bottom: 1.25rem;
          background: var(--color-warm-bg);
        }
        .route-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 0.5rem;
        }
        .route-num {
          font-size: 0.8rem;
          font-weight: 800;
          background: var(--color-primary);
          color: #fff;
          padding: 2px 8px;
          border-radius: 4px;
          margin-right: 0.5rem;
        }
        .route-header h3 {
          display: inline;
          font-size: 1.15rem;
          color: var(--color-primary);
        }
        .route-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 1.5rem;
          font-size: 0.82rem;
          color: var(--color-text-secondary);
          margin: 0.75rem 0;
          padding: 0.5rem 0;
          border-top: 1px dashed var(--color-border);
          border-bottom: 1px dashed var(--color-border);
        }
        .mini-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.82rem;
          background: #fff;
          margin-top: 0.5rem;
        }
        .mini-table th, .mini-table td {
          padding: 6px 10px;
          border: 1px solid var(--color-border-light);
        }
        .mini-table th { background: #F8FAFC; }
        .news-admin-item {
          border-bottom: 1px solid var(--color-border-light);
          padding: 1rem 0;
        }
        .news-admin-item:last-child { border-bottom: none; }
        .news-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 0.35rem;
        }
        .news-foot {
          display: flex;
          justify-content: space-between;
          font-size: 0.75rem;
          color: var(--color-text-muted);
        }
        .loading-state {
          text-align: center;
          padding: 3rem;
          color: var(--color-text-muted);
        }
        @media (max-width: 900px) {
          .metrics-grid {
            grid-template-columns: 1fr 1fr;
          }
          .admin-header {
            flex-direction: column;
            gap: 1rem;
            text-align: center;
          }
        }
      `}</style>
    </div>
  );
}
