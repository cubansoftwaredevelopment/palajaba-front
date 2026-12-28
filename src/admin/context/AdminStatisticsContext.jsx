import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { clearAdminToken, getAdminToken } from '../utils/adminAuth.js'
import { getUserFacingMessage, isSessionError } from '../../shared/utils/userFacingError.js'
import {
  fetchAdminBusinessesByProvince,
  fetchAdminDeliveryMap,
  fetchAdminDeviceStats,
  fetchAdminOrderSalesChart,
  fetchAdminOrdersChart,
  fetchAdminOrdersLocations,
  fetchAdminOrdersTopBusinesses,
  fetchAdminRevenueChart,
  fetchAdminTopPopularProducts,
  fetchAdminTopSoldProducts,
  fetchAdminStats,
  fetchAdminTrafficChart,
  fetchAdminTrafficLocations,
  fetchAdminTrafficPatterns,
} from '../api.js'
import { POLL_MS, buildChartQuery, isMultiDayRange, periodLabel } from '../utils/adminStatistics.js'

function resetAdminStatisticsErrors(setters) {
  setters.setError('')
  setters.setRevenueError('')
  setters.setTrafficError('')
  setters.setLocationsError('')
  setters.setPatternsError('')
  setters.setOrdersError('')
  setters.setSalesError('')
  setters.setTopBusinessesError('')
  setters.setTopSoldError('')
  setters.setTopPopularError('')
  setters.setOrdersLocationsError('')
  setters.setDeliveryMapError('')
  setters.setDevicesError('')
  setters.setChartsLoading(true)
}

function adminStatisticsJobs(token, query) {
  return [
    () => fetchAdminStats(token, query),
    () => fetchAdminBusinessesByProvince(token, query),
    () => fetchAdminRevenueChart(token, query),
    () => fetchAdminTrafficChart(token, query),
    () => fetchAdminTrafficLocations(token, query),
    () => fetchAdminTrafficPatterns(token, query),
    () => fetchAdminOrdersChart(token, query),
    () => fetchAdminOrderSalesChart(token, query),
    () => fetchAdminOrdersTopBusinesses(token, query),
    () => fetchAdminTopSoldProducts(token, query),
    () => fetchAdminTopPopularProducts(token, query),
    () => fetchAdminOrdersLocations(token, query),
    () => fetchAdminDeliveryMap(token, query),
    () => fetchAdminDeviceStats(token, query),
  ]
}

function applyAdminStatisticsResults(results, silent, setters) {
  const apply = (index, setter, errorSetter, fallback) => {
    const result = results[index]
    if (result.status === 'fulfilled') {
      setter(result.value)
      if (!silent) errorSetter?.('')
      return
    }
    if (silent) return
    setter(null)
    errorSetter?.(getUserFacingMessage(result.reason, fallback))
  }

  apply(0, setters.setStats, setters.setError, 'No pudimos cargar las estadísticas.')
  apply(1, setters.setProvinceStats, setters.setError, 'No pudimos cargar las estadísticas.')
  apply(2, setters.setRevenueChart, setters.setRevenueError, 'No pudimos cargar el gráfico de recaudación.')
  apply(3, setters.setTrafficChart, setters.setTrafficError, 'No pudimos cargar el gráfico de tráfico.')
  apply(4, setters.setTrafficLocations, setters.setLocationsError, 'No pudimos cargar el desglose de tráfico.')
  apply(5, setters.setTrafficPatterns, setters.setPatternsError, 'No pudimos cargar el desglose de tráfico.')
  apply(6, setters.setOrdersChart, setters.setOrdersError, 'No pudimos cargar el análisis de pedidos.')
  apply(7, setters.setSalesChart, setters.setSalesError, 'No pudimos cargar el monto vendido.')
  apply(8, setters.setTopBusinesses, setters.setTopBusinessesError, 'No pudimos cargar el análisis de pedidos.')
  apply(9, setters.setTopSoldProducts, setters.setTopSoldError, 'No pudimos cargar los productos más vendidos.')
  apply(10, setters.setTopPopularProducts, setters.setTopPopularError, 'No pudimos cargar los productos más populares.')
  apply(11, setters.setOrdersLocations, setters.setOrdersLocationsError, 'No pudimos cargar el análisis de pedidos.')
  apply(12, setters.setDeliveryMap, setters.setDeliveryMapError, 'No pudimos cargar el mapa de domicilios.')
  apply(13, setters.setDeviceStats, setters.setDevicesError, 'No pudimos cargar los dispositivos.')
}

const AdminStatisticsContext = createContext(null)

function buildAdminStatisticsValue(state) {
  return {
    granularity: state.granularity,
    setGranularity: state.setGranularity,
    range: state.range,
    setRange: state.setRange,
    stats: state.stats,
    provinceStats: state.provinceStats,
    revenueChart: state.revenueChart,
    trafficChart: state.trafficChart,
    trafficLocations: state.trafficLocations,
    trafficPatterns: state.trafficPatterns,
    ordersChart: state.ordersChart,
    salesChart: state.salesChart,
    topBusinesses: state.topBusinesses,
    topSoldProducts: state.topSoldProducts,
    topPopularProducts: state.topPopularProducts,
    ordersLocations: state.ordersLocations,
    deliveryMap: state.deliveryMap,
    deviceStats: state.deviceStats,
    loading: state.loading,
    chartsLoading: state.chartsLoading,
    error: state.error,
    revenueError: state.revenueError,
    trafficError: state.trafficError,
    locationsError: state.locationsError,
    patternsError: state.patternsError,
    ordersError: state.ordersError,
    salesError: state.salesError,
    topBusinessesError: state.topBusinessesError,
    topSoldError: state.topSoldError,
    topPopularError: state.topPopularError,
    ordersLocationsError: state.ordersLocationsError,
    deliveryMapError: state.deliveryMapError,
    devicesError: state.devicesError,
    pulling: state.pulling,
    periodLabel: periodLabel(state.stats),
    multiDay: state.granularity !== 'daily' || isMultiDayRange(state.range, state.deviceStats?.points?.length ?? 0),
  }
}

export function AdminStatisticsProvider({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [granularity, setGranularity] = useState('daily')
  const [range, setRange] = useState(null)
  const [stats, setStats] = useState(null)
  const [provinceStats, setProvinceStats] = useState(null)
  const [revenueChart, setRevenueChart] = useState(null)
  const [trafficChart, setTrafficChart] = useState(null)
  const [trafficLocations, setTrafficLocations] = useState(null)
  const [trafficPatterns, setTrafficPatterns] = useState(null)
  const [ordersChart, setOrdersChart] = useState(null)
  const [salesChart, setSalesChart] = useState(null)
  const [topBusinesses, setTopBusinesses] = useState(null)
  const [topSoldProducts, setTopSoldProducts] = useState(null)
  const [topPopularProducts, setTopPopularProducts] = useState(null)
  const [ordersLocations, setOrdersLocations] = useState(null)
  const [deliveryMap, setDeliveryMap] = useState(null)
  const [deviceStats, setDeviceStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [chartsLoading, setChartsLoading] = useState(true)
  const [error, setError] = useState('')
  const [revenueError, setRevenueError] = useState('')
  const [trafficError, setTrafficError] = useState('')
  const [locationsError, setLocationsError] = useState('')
  const [patternsError, setPatternsError] = useState('')
  const [ordersError, setOrdersError] = useState('')
  const [salesError, setSalesError] = useState('')
  const [topBusinessesError, setTopBusinessesError] = useState('')
  const [topSoldError, setTopSoldError] = useState('')
  const [topPopularError, setTopPopularError] = useState('')
  const [ordersLocationsError, setOrdersLocationsError] = useState('')
  const [deliveryMapError, setDeliveryMapError] = useState('')
  const [devicesError, setDevicesError] = useState('')
  const [pulling, setPulling] = useState(false)
  const pullSeq = useRef(0)

  const handleSessionError = useCallback(
    (err) => {
      if (isSessionError(err)) {
        clearAdminToken()
        navigate('/admin', { replace: true })
        return true
      }
      return false
    },
    [navigate],
  )

  const chartQuery = useMemo(() => buildChartQuery(granularity, range), [granularity, range])

  const loadAll = useCallback(
    async ({ silent = false } = {}) => {
      const pullId = pullSeq.current + 1
      pullSeq.current = pullId
      setPulling(true)
      const setters = {
        setStats, setProvinceStats, setRevenueChart, setTrafficChart, setTrafficLocations, setTrafficPatterns,
        setOrdersChart, setSalesChart, setTopBusinesses, setTopSoldProducts, setTopPopularProducts,
        setOrdersLocations, setDeliveryMap, setDeviceStats, setError, setRevenueError, setTrafficError,
        setLocationsError, setPatternsError, setOrdersError, setSalesError, setTopBusinessesError,
        setTopSoldError, setTopPopularError, setOrdersLocationsError, setDeliveryMapError, setDevicesError,
        setChartsLoading,
      }
      if (!silent) resetAdminStatisticsErrors(setters)

      const token = getAdminToken()
      const jobs = adminStatisticsJobs(token, chartQuery)

      let results
      try {
        results = await Promise.allSettled(jobs.map((run) => run()))
      } finally {
        if (pullSeq.current === pullId) setPulling(false)
      }
      if (results.some((result) => result.status === 'rejected' && handleSessionError(result.reason))) {
        return
      }

      applyAdminStatisticsResults(results, silent, setters)

      if (!silent) {
        setLoading(false)
        setChartsLoading(false)
      }
    },
    [chartQuery, handleSessionError],
  )

  useEffect(() => {
    loadAll({ silent: false })
  }, [loadAll, location.pathname])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      loadAll({ silent: true })
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [loadAll])

  const value = useMemo(
    () => buildAdminStatisticsValue({
      granularity, setGranularity, range, setRange, stats, provinceStats, revenueChart, trafficChart,
      trafficLocations, trafficPatterns, ordersChart, salesChart, topBusinesses, topSoldProducts,
      topPopularProducts, ordersLocations, deliveryMap, deviceStats, loading, chartsLoading, error,
      revenueError, trafficError, locationsError, patternsError, ordersError, salesError,
      topBusinessesError, topSoldError, topPopularError, ordersLocationsError, deliveryMapError,
      devicesError, pulling,
    }),
    [
      granularity, range, stats, provinceStats, revenueChart, trafficChart, trafficLocations,
      trafficPatterns, ordersChart, salesChart, topBusinesses, topSoldProducts, topPopularProducts,
      ordersLocations, deliveryMap, deviceStats, loading, chartsLoading, error, revenueError,
      trafficError, locationsError, patternsError, ordersError, salesError, topBusinessesError,
      topSoldError, topPopularError, ordersLocationsError, deliveryMapError, devicesError, pulling,
    ],
  )

  return (
    <AdminStatisticsContext.Provider value={value}>
      {typeof children === 'function' ? children(value) : children}
    </AdminStatisticsContext.Provider>
  )
}
