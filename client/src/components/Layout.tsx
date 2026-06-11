import { NavLink, Outlet } from 'react-router-dom';

export function Layout() {
  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">TW-Analytics · Timekeeper</span>
        <nav>
          <NavLink to="/" end>
            Timer
          </NavLink>
          <NavLink to="/entries">Entries</NavLink>
          <NavLink to="/clients">Clients</NavLink>
          <NavLink to="/invoices">Invoices</NavLink>
        </nav>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
