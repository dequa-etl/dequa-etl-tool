import React, { useState, useEffect } from 'react';
import { Bell, Ticket, Sparkles, Send, ShieldCheck, CheckCircle2, Sliders } from 'lucide-react';
import { AlertSettings } from './AlertSettings';
import { TicketIntegrationSettings } from './TicketIntegrationSettings';
import { trackAnalytics } from '../utils/featureFlags';

interface IntegratedNotificationSettingsProps {
  currentUser: any;
  environment: string;
  initialTab?: 'channels' | 'tickets';
}

export const IntegratedNotificationSettings: React.FC<IntegratedNotificationSettingsProps> = ({
  currentUser,
  environment,
  initialTab = 'channels'
}) => {
  const [activeTab, setActiveTab] = useState<'channels' | 'tickets'>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleTabChange = (tab: 'channels' | 'tickets') => {
    setActiveTab(tab);
    trackAnalytics('settings_notification_tab_switched', { tab });
  };

  return (
    <div className="space-y-4">
      {/* Settings Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
                <Bell className="w-5 h-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Notifications & Ticket Integrations
                  </h2>
                  <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                    Integrations
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage outbound alerting channels, webhook payloads, and two-way ticketing sync
                </p>
              </div>
            </div>
          </div>

          {/* Sub-tab switcher */}
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => handleTabChange('channels')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                activeTab === 'channels'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              Alert Channels (Slack / Email / Webhooks)
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('tickets')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                activeTab === 'tickets'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" />
              ITSM & Tickets (Jira / Azure / ServiceNow)
            </button>
          </div>
        </div>
      </div>

      {/* Tab Body */}
      <div>
        {activeTab === 'channels' ? (
          <AlertSettings currentUser={currentUser} environment={environment} />
        ) : (
          <TicketIntegrationSettings currentUser={currentUser} />
        )}
      </div>
    </div>
  );
};
