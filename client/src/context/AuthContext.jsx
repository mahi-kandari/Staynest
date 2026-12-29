import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { getToken, setToken, clearToken } from '../utils/tokenStorage';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const navigate = useNavigate();
  // Where to go after a successful login/signup (e.g. Become a host
  // clicked while signed out continues into the host flow).
  const pendingRedirectRef = useRef(null);
  const pendingOnSuccessRef = useRef(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login'); // 'login' | 'register'

  useEffect(() => {
    const checkAuth = async () => {
      const token = getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.get('/auth/me');
        if (data.success) {
          setUser(data.data);
        }
      } catch (err) {
        console.error('Session validation error:', err);
        clearToken();
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = async (email, password) => {
    try {
      const { data } = await api.post('/auth/login', { email, password });
      if (data.success) {
        setToken(data.data.token);
        setUser(data.data);
        setAuthModalOpen(false);
        if (pendingRedirectRef.current) {
          const target = pendingRedirectRef.current;
          pendingRedirectRef.current = null;
          navigate(target);
        }
        if (pendingOnSuccessRef.current) {
          const onSuccess = pendingOnSuccessRef.current;
          pendingOnSuccessRef.current = null;
          onSuccess();
        }
        return { success: true };
      }
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || (err.response ? 'Login failed. Please try again.' : 'Could not reach Staynest. Check your connection and try again.'),
      };
    }
  };

  const register = async (name, email, password, role = 'guest') => {
    try {
      const { data } = await api.post('/auth/register', { name, email, password, role });
      if (data.success) {
        setToken(data.data.token);
        setUser(data.data);
        setAuthModalOpen(false);
        if (pendingRedirectRef.current) {
          const target = pendingRedirectRef.current;
          pendingRedirectRef.current = null;
          navigate(target);
        }
        if (pendingOnSuccessRef.current) {
          const onSuccess = pendingOnSuccessRef.current;
          pendingOnSuccessRef.current = null;
          onSuccess();
        }
        return { success: true };
      }
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || (err.response ? 'Registration failed. Please try again.' : 'Could not reach Staynest. Check your connection and try again.'),
      };
    }
  };

  const logout = () => {
    clearToken();
    setUser(null);
  };

  const openAuthModal = (mode = 'login', { redirectTo, onSuccess } = {}) => {
    pendingRedirectRef.current = redirectTo ?? null;
    pendingOnSuccessRef.current = onSuccess ?? null;
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    pendingRedirectRef.current = null;
    pendingOnSuccessRef.current = null;
    setAuthModalOpen(false);
  };

  const updateUser = (updates) => {
    setUser((current) => (current ? { ...current, ...updates } : current));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        authModalOpen,
        authModalMode,
        setAuthModalMode,
        openAuthModal,
        closeAuthModal,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
