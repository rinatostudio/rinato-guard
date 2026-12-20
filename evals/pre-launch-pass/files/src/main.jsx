import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Customers from './pages/Customers.jsx';
import Upgrade from './pages/Upgrade.jsx';
import Admin from './pages/Admin.jsx';
import Login from './pages/Login.jsx';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/shops/:shopId/customers" element={<Customers />} />
      <Route path="/shops/:shopId/upgrade" element={<Upgrade />} />
      <Route path="/admin" element={<Admin />} />
    </Routes>
  </BrowserRouter>,
);
