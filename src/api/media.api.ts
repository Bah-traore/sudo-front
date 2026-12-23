import axios from 'axios'
import { getJSON } from './client'

export interface UploadedLessonImage {
  success: boolean
  id: number
  src: string
  alt: string
  title: string
}

export async function uploadLessonImage(
  lessonId: string,
  file: File,
  alt: string,
  onProgress: (percent: number) => void,
): Promise<UploadedLessonImage> {
  const { csrf_token } = await getJSON<{ csrf_token: string }>('/api/auth/csrf/')
  const data = new FormData()
  data.append('image', file, file.name)
  data.append('title', alt || file.name.replace(/\.[^.]+$/, ''))
  data.append('alt', alt)
  const baseURL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
  const response = await axios.post<UploadedLessonImage>(
    `${baseURL}/superadmin/apprentissage/lecons/${encodeURIComponent(lessonId)}/bureau/upload-image/`,
    data,
    {
      withCredentials: true,
      headers: { 'X-CSRFToken': csrf_token, Accept: 'application/json' },
      onUploadProgress: (event) => {
        if (event.total) onProgress(Math.round((event.loaded / event.total) * 100))
      },
    },
  )
  if (!response.data.success || !response.data.id || !response.data.src) throw new Error('Le serveur n’a pas confirmé l’enregistrement de l’image.')
  return response.data
}
