<template>
  <footer class="app-footer">
    <div class="app-footer__inner">
      <p class="app-footer__text">QWOJ · 校内编程比赛与日常训练在线评测平台</p>
      <p class="app-footer__sub">信息工程部 前端技术组 · Vue3 + FastAPI</p>
    </div>
  </footer>
</template>

<script setup lang="ts"></script>

<style scoped>
.app-footer {
  border-top: 1px solid var(--qwoj-divider);
  background: var(--qwoj-card-bg);
  padding: var(--qwoj-space-6) 0;
  margin-top: var(--qwoj-space-8);
}

.app-footer__inner {
  max-width: var(--qwoj-max-width);
  margin: 0 auto;
  padding: 0 var(--qwoj-space-6);
  text-align: center;
}

.app-footer__text {
  margin: 0;
  font-size: var(--qwoj-font-size-body);
  color: var(--qwoj-text-secondary);
}

.app-footer__sub {
  margin: var(--qwoj-space-1) 0 0;
  font-size: var(--qwoj-font-size-small);
  color: var(--qwoj-text-tertiary);
}
</style>
