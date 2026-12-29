import type { RouteRecordRaw } from 'vue-router';

export const authRoutes: RouteRecordRaw[] = [
  { path: '/sign-in', name: 'sign-in', component: () => import('./SignInView.vue'), meta: { layout: 'bare', backdrop: 'none', auth: 'guest' } },
  { path: '/sign-up', name: 'sign-up', component: () => import('./SignUpView.vue'), meta: { layout: 'bare', backdrop: 'none', auth: 'guest' } },
  { path: '/verify-email', name: 'verify-email', component: () => import('./VerifyEmailView.vue'), meta: { layout: 'bare', backdrop: 'none' } },
];
