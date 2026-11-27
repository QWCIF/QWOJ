<template>
  <div class="home-page">
    <!-- Hero：浅紫背景 + 小面积装饰，克制不铺满渐变 -->
    <section class="home-hero">
      <div class="page-container">
        <div class="home-hero__content">
          <h1 class="home-hero__title">QWOJ 在线评测平台</h1>
          <p class="home-hero__subtitle">
            校内编程比赛与日常训练的一站式平台，支持 C++14 与 Python 3
          </p>
          <div class="home-hero__actions">
            <el-button type="primary" size="large" @click="router.push('/problems')">
              开始刷题
            </el-button>
            <el-button size="large" @click="router.push('/contests')">查看比赛</el-button>
          </div>
        </div>
      </div>
    </section>

    <!-- 平台数据统计 -->
    <section class="page-container">
      <div class="home-stats">
        <div v-for="stat in stats" :key="stat.label" class="home-stats__item qwoj-card">
          <div class="home-stats__value">{{ stat.value }}</div>
          <div class="home-stats__label">{{ stat.label }}</div>
        </div>
      </div>
    </section>

    <!-- 快捷入口 -->
    <section class="page-container">
      <div class="home-entry">
        <div
          v-for="entry in entries"
          :key="entry.title"
          class="home-entry__card qwoj-card qwoj-card-hover"
          role="button"
          tabindex="0"
          @click="router.push(entry.to)"
          @keydown.enter="router.push(entry.to)"
        >
          <el-icon :size="28" class="home-entry__icon">
            <component :is="entry.icon" />
          </el-icon>
          <h3 class="home-entry__title">{{ entry.title }}</h3>
          <p class="home-entry__desc">{{ entry.desc }}</p>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()

// TODO(阶段4)：接入 Mock / 真实 API 统计接口，替换静态占位数据
const stats = [
  { label: '题目总数', value: '128' },
  { label: '比赛场次', value: '12' },
  { label: '提交总数', value: '3.4k+' },
  { label: '注册用户', value: '256' },
]

const entries = [
  { title: '比赛', desc: '查看进行中与即将开始的比赛', to: '/contests', icon: 'Trophy' },
  { title: '题目', desc: '按难度与标签浏览全部题目', to: '/problems', icon: 'Document' },
  { title: '排行榜', desc: '查看校内排名与成绩', to: '/rankings', icon: 'DataLine' },
  { title: '提交记录', desc: '追踪你的评测提交', to: '/submissions', icon: 'List' },
]
</script>

<style scoped>
.home-hero {
  background: var(--qwoj-primary-light-bg);
  border-bottom: 1px solid var(--qwoj-primary-border);
}

.home-hero__content {
  padding: var(--qwoj-space-10) 0;
  max-width: 720px;
}

.home-hero__title {
  margin: 0 0 var(--qwoj-space-3);
  font-size: 28px;
  font-weight: 700;
  color: var(--qwoj-text-primary);
}

.home-hero__subtitle {
  margin: 0 0 var(--qwoj-space-6);
  font-size: 16px;
  color: var(--qwoj-text-secondary);
}

.home-hero__actions {
  display: flex;
  gap: var(--qwoj-space-3);
}

.home-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--qwoj-space-4);
  margin-top: var(--qwoj-space-6);
}

.home-stats__item {
  text-align: center;
}

.home-stats__value {
  font-size: 28px;
  font-weight: 700;
  color: var(--qwoj-primary);
}

.home-stats__label {
  margin-top: var(--qwoj-space-2);
  font-size: var(--qwoj-font-size-body);
  color: var(--qwoj-text-secondary);
}

.home-entry {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--qwoj-space-4);
  margin-top: var(--qwoj-space-4);
}

.home-entry__card {
  cursor: pointer;
  outline: none;
}

.home-entry__card:focus-visible {
  box-shadow: 0 0 0 2px var(--qwoj-primary);
}

.home-entry__icon {
  color: var(--qwoj-primary);
}

.home-entry__title {
  margin: var(--qwoj-space-3) 0 var(--qwoj-space-2);
  font-size: var(--qwoj-font-size-heading);
  font-weight: 600;
  color: var(--qwoj-text-primary);
}

.home-entry__desc {
  margin: 0;
  font-size: var(--qwoj-font-size-aux);
  color: var(--qwoj-text-tertiary);
}

@media (max-width: 768px) {
  .home-stats {
    grid-template-columns: repeat(2, 1fr);
  }

  .home-entry {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
