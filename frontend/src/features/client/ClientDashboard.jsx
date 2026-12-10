
function ClientDashboard({ user, onLogout, children }) {
  return (
    <div className="page">
      <header className="topbar">
        <div>
          <h1>GeoAssist</h1>
          <p>Espace client</p>
        </div>

        <div className="user-info">
          <span>{user?.name}</span>

          <button
            type="button"
            className="secondary-button"
            onClick={onLogout}
          >
            Déconnexion
          </button>
        </div>
      </header>

      <main className="dashboard-content">
        {children}
      </main>
    </div>
  );
}

export default ClientDashboard;
