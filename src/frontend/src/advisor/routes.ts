import type { RouteRecordRaw } from 'vue-router';
import { APP_PAGE } from '../route-meta.js';

export const advisorRoutes: RouteRecordRaw[] = [
  {
    path: '/advisor',
    name: 'advisor',
    component: () => import('./AdvisorView.vue'),
    meta: {
      ...APP_PAGE,
      onboarding: 'optional',
      keepAlive: true,
      backdrop: 'paper',
      menu: { icon: 'chat', label: { vi: 'Trợ lý học vụ', en: 'Advisor chat' }, sidebar: true },
    },
  },
];
