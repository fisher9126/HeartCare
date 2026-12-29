import { createContext, useContext, useState } from 'react';
import { getStoredAuth } from '../lib/api';

const AuthContext = createContext(null);

export function getDefaultRouteForRole(role) {
  switch (role) {
    case 'PATIENT':
      return '/';
    case 'RECEPTIONIST':
      return '/le-tan';
    case 'DOCTOR':
      return '/hang-doi';
    case 'ADMIN':
      return '/thong-ke';
    default:
      return '/dang-nhap';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredAuth());

  const login = (authData) => {
    localStorage.setItem('heartcare_auth', JSON.stringify(authData));
    setUser(authData);
  };

  const logout = () => {
    localStorage.removeItem('heartcare_auth');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, getDefaultRouteForRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
