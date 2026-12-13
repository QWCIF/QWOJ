import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

/**
 * QWOJ 路由表
 * 权限：访客可浏览公开内容；提交/个人中心需登录；管理后台需 admin。
 */
const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      {
        path: '',
        name: 'home',
        component: () => import('@/pages/HomePage.vue'),
        meta: { title: '首页' },
      },
      {
        path: 'contests',
        name: 'contest-list',
        component: () => import('@/pages/contest/ContestListPage.vue'),
        meta: { title: '比赛列表' },
      },
      {
        path: 'contests/:id',
        name: 'contest-detail',
        component: () => import('@/pages/contest/ContestDetailPage.vue'),
        meta: { title: '比赛详情' },
      },
      {
        path: 'contests/:id/rank',
        name: 'contest-rank',
        component: () => import('@/pages/contest/ContestRankPage.vue'),
        // 加入比赛后才能查看排行榜（守卫会校验并引导回详情页）
        meta: { title: '比赛排行榜', requiresContestJoin: true },
      },
      {
        path: 'problems',
        name: 'problem-list',
        component: () => import('@/pages/problem/ProblemListPage.vue'),
        // 参赛期间若比赛关闭题库，守卫拦截
        meta: { title: '题目列表', contestLockResource: 'problem-bank' },
      },
      {
        path: 'problems/:id',
        name: 'problem-detail',
        component: () => import('@/pages/problem/ProblemDetailPage.vue'),
        // 同上；带 ?contestId= 时视为比赛题目，由接口判定是否放行
        meta: { title: '题目详情', contestLockResource: 'problem-bank' },
      },
      {
        path: 'submissions',
        name: 'submission-list',
        component: () => import('@/pages/submission/SubmissionListPage.vue'),
        meta: {
          title: '提交记录',
          requiresAuth: true,
          contestLockResource: 'submission-records',
        },
      },
      {
        path: 'submissions/:id',
        name: 'submission-detail',
        component: () => import('@/pages/submission/SubmissionDetailPage.vue'),
        meta: {
          title: '提交详情',
          requiresAuth: true,
          contestLockResource: 'submission-records',
        },
      },
      {
        path: 'rankings',
        name: 'ranking',
        component: () => import('@/pages/ranking/RankingPage.vue'),
        meta: { title: '排行榜' },
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('@/pages/user/ProfilePage.vue'),
        meta: { title: '个人中心', requiresAuth: true },
      },
    ],
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/pages/auth/LoginPage.vue'),
    meta: { title: '登录' },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/pages/auth/RegisterPage.vue'),
    meta: { title: '注册' },
  },
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { requiresAuth: true, roles: ['admin'] },
    children: [
      {
        path: '',
        redirect: '/admin/problems',
      },
      {
        path: 'problems',
        name: 'admin-problems',
        component: () => import('@/pages/admin/AdminProblemsPage.vue'),
        meta: { title: '题目管理', requiresAuth: true, roles: ['admin'] },
      },
      {
        path: 'contests',
        name: 'admin-contests',
        component: () => import('@/pages/admin/AdminContestsPage.vue'),
        meta: { title: '比赛管理', requiresAuth: true, roles: ['admin'] },
      },
      {
        path: 'announcements',
        name: 'admin-announcements',
        component: () => import('@/pages/admin/AdminAnnouncementsPage.vue'),
        meta: { title: '公告管理', requiresAuth: true, roles: ['admin'] },
      },
      {
        path: 'users',
        name: 'admin-users',
        component: () => import('@/pages/admin/AdminUsersPage.vue'),
        meta: { title: '用户管理', requiresAuth: true, roles: ['admin'] },
      },
      {
        path: 'submissions',
        name: 'admin-submissions',
        component: () => import('@/pages/admin/AdminSubmissionsPage.vue'),
        meta: { title: '提交记录管理', requiresAuth: true, roles: ['admin'] },
      },
    ],
  },
  {
    path: '/403',
    name: 'forbidden',
    component: () => import('@/pages/error/ForbiddenPage.vue'),
    meta: { title: '无权限' },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/pages/error/NotFoundPage.vue'),
    meta: { title: '页面不存在' },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    return { top: 0 }
  },
})

export default router
