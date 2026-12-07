import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "admin-lte/dist/css/adminlte.min.css";
import "./admin.css";
import AdminApp from "./AdminApp.jsx";

document.body.classList.add("layout-fixed", "sidebar-expand-lg", "bg-body-tertiary");
document.title = "Admin | Kala Ka Kissa";

createRoot(document.getElementById("root")).render(
  <BrowserRouter basename="/admin"><AdminApp /></BrowserRouter>
);
