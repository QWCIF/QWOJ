import { useSubmissionUpload, type SubmissionUploadOptions } from './useSubmissionUpload'
import { useResultFile } from './useResultFile'

/**
 * 提交全流程 composable
 * 串联「上传 JSON 文件 → 轮询状态 → GET 结果文件 → 解析/下载」，
 * 供题目详情/提交页一步到位调用；状态字段显式重命名避免命名冲突。
 */
export function useSubmissionFlow() {
  const uploader = useSubmissionUpload()
  const resultFile = useResultFile()

  /** 提交并自动进入评测结果轮询 */
  async function submit(options: SubmissionUploadOptions): Promise<number | null> {
    const data = await uploader.upload(options)
    if (!data) return null

    await resultFile.run({
      submissionId: data.submissionId,
      statusUrl: data.statusUrl,
      resultFileUrl: data.resultFileUrl,
    })

    return data.submissionId
  }

  return {
    // 上传阶段
    uploading: uploader.uploading,
    uploadProgress: uploader.progress,
    uploadError: uploader.error,
    lastData: uploader.lastData,
    upload: uploader.upload,
    cancelUpload: uploader.cancel,
    resetUpload: uploader.reset,

    // 结果获取阶段
    resultLoading: resultFile.loading,
    polling: resultFile.polling,
    status: resultFile.status,
    resultProgress: resultFile.progress,
    judgeResult: resultFile.judgeResult,
    fileResult: resultFile.fileResult,
    resultError: resultFile.error,
    runResult: resultFile.run,
    fetchResult: resultFile.fetchResult,
    downloadResult: resultFile.download,
    resetResult: resultFile.reset,
    cancelResult: resultFile.cancel,
    disposeResult: resultFile.dispose,

    // 全流程
    submit,
  }
}
