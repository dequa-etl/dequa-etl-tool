import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  en: {
    translation: {
      dashboard: "Dashboard",
      history: "Validation History",
      playground: "AI Playground",
      connections: "Connections",
      pipelines: "Pipelines",
      alerts: "Alerts & Incidents",
      reports: "Scheduled Reports",
      health: "System Health",
      lineage: "Data Lineage",
      docs: "Documentation",
      management: "User Management",
      agents: "Custom Agents",
      incidents: "Incident Board",
      catalog: "Data Catalog",
      search: "Search",
      help: "Help Center",
      theme: "Toggle Theme",
      logout: "Sign Out",
      welcome: "Welcome back",
    }
  },
  es: {
    translation: {
      dashboard: "Panel de control",
      history: "Historial de validación",
      playground: "Entorno de IA",
      connections: "Conexiones",
      pipelines: "Tuberías",
      alerts: "Alertas e Incidentes",
      reports: "Informes Programados",
      health: "Salud del Sistema",
      lineage: "Linaje de Datos",
      docs: "Documentación",
      management: "Gestión de Usuarios",
      agents: "Agentes Personalizados",
      incidents: "Tablero de Incidentes",
      catalog: "Catálogo de Datos",
      search: "Buscar",
      help: "Centro de ayuda",
      theme: "Alternar Tema",
      logout: "Cerrar sesión",
      welcome: "Bienvenido de nuevo",
    }
  }
};

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: "en", // default language
    fallbackLng: "en",
    interpolation: {
      escapeValue: false // react already safes from xss
    }
  });

export default i18n;
