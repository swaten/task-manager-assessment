import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { errorMessage } from '../api/client'

/**
 * Runs an async API call whenever `deps` change and exposes { data, loading, error, reload, setData }.
 * Stale responses are cancelled with an AbortController, so fast filter changes never race.
 *
 *   const { data, loading, error, reload } = useApi((signal) => tasksApi.list(params, { signal }), [params])
 */
export default function useApi(fetcher, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    fetcherRef
      .current(controller.signal)
      .then((result) => setData(result))
      .catch((err) => {
        if (axios.isCancel(err) || err?.name === 'CanceledError') return
        setError({ message: errorMessage(err), status: err?.response?.status })
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])

  return { data, loading, error, reload, setData }
}
