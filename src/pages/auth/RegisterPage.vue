<template>
  <div class="auth-page">
    <div class="auth-card qwoj-card">
      <div class="auth-card__logo">Q</div>
      <h1 class="auth-card__title">注册 QWOJ</h1>
      <p class="auth-card__subtitle">创建账号，加入校内编程社区</p>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
        @submit.prevent="handleSubmit"
      >
        <el-form-item label="用户名" prop="username">
          <el-input
            v-model="form.username"
            placeholder="3-20 位字母、数字或下划线"
            :prefix-icon="User"
          />
        </el-form-item>
        <el-form-item label="昵称" prop="nickname">
          <el-input v-model="form.nickname" placeholder="用于展示的名字" :prefix-icon="Postcard" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            placeholder="至少 6 位"
            :prefix-icon="Lock"
          />
        </el-form-item>
        <el-form-item label="确认密码" prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            type="password"
            show-password
            placeholder="再次输入密码"
            :prefix-icon="Lock"
          />
        </el-form-item>
        <el-form-item label="邮箱（选填）" prop="email">
          <el-input v-model="form.email" placeholder="example@school.edu" :prefix-icon="Message" />
        </el-form-item>
        <el-form-item>
          <el-button
            type="primary"
            class="auth-card__submit"
            :loading="authStore.loading"
            @click="handleSubmit"
          >
            注册
          </el-button>
        </el-form-item>
      </el-form>

      <p class="auth-card__switch">
        已有账号？
        <RouterLink to="/login">立即登录</RouterLink>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Lock, Message, Postcard, User } from '@element-plus/icons-vue'

import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const formRef = ref<FormInstance>()

const form = reactive({
  username: '',
  nickname: '',
  password: '',
  confirmPassword: '',
  email: '',
})

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    {
      pattern: /^[a-zA-Z0-9_]{3,20}$/,
      message: '3-20 位字母、数字或下划线',
      trigger: 'blur',
    },
  ],
  nickname: [{ required: true, message: '请输入昵称', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== form.password) {
          callback(new Error('两次输入的密码不一致'))
        } else {
          callback()
        }
      },
      trigger: 'blur',
    },
  ],
  email: [{ type: 'email', message: '邮箱格式不正确', trigger: 'blur' }],
}

async function handleSubmit(): Promise<void> {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }

  try {
    await authStore.register({
      username: form.username,
      password: form.password,
      nickname: form.nickname,
      email: form.email || undefined,
    })
    ElMessage.success('注册成功')
    router.push('/')
  } catch {
    // 错误提示已由 axios 拦截器统一处理
  }
}
</script>

<style scoped>
.auth-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--qwoj-space-6);
  background: var(--qwoj-bg);
}

.auth-card {
  width: 100%;
  max-width: 420px;
  padding: var(--qwoj-space-8);
}

.auth-card__logo {
  width: 48px;
  height: 48px;
  border-radius: var(--qwoj-radius-lg);
  background: var(--qwoj-primary);
  color: #fff;
  font-weight: 700;
  font-size: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto var(--qwoj-space-4);
}

.auth-card__title {
  margin: 0 0 var(--qwoj-space-2);
  font-size: 22px;
  font-weight: 600;
  text-align: center;
  color: var(--qwoj-text-primary);
}

.auth-card__subtitle {
  margin: 0 0 var(--qwoj-space-6);
  text-align: center;
  color: var(--qwoj-text-tertiary);
  font-size: var(--qwoj-font-size-aux);
}

.auth-card__submit {
  width: 100%;
}

.auth-card__switch {
  margin: var(--qwoj-space-4) 0 0;
  text-align: center;
  font-size: var(--qwoj-font-size-aux);
  color: var(--qwoj-text-secondary);
}
</style>
