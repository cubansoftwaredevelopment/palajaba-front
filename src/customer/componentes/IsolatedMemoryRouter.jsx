import { useLayoutEffect, useMemo, useState } from 'react'
import {
  UNSAFE_DataRouterContext as DataRouterContext,
  UNSAFE_DataRouterStateContext as DataRouterStateContext,
  UNSAFE_LocationContext as LocationContext,
  UNSAFE_NavigationContext as NavigationContext,
  UNSAFE_RouteContext as RouteContext,
  UNSAFE_createMemoryHistory as createMemoryHistory,
} from 'react-router-dom'

const EMPTY_ROUTE = { outlet: null, matches: [], isDataRoute: false }

export default function IsolatedMemoryRouter({ initialEntries, historyRef, children }) {
  const [history] = useState(() => createMemoryHistory({ initialEntries, v5Compat: true }))
  if (historyRef) historyRef.current = history
  const [state, setState] = useState({ action: history.action, location: history.location })

  useLayoutEffect(() => history.listen(setState), [history])

  const navigation = useMemo(() => ({
    basename: '/',
    navigator: history,
    static: false,
    future: {},
  }), [history])

  const location = useMemo(() => ({
    location: state.location,
    navigationType: state.action,
  }), [state.action, state.location])

  return (
    <DataRouterContext.Provider value={null}>
      <DataRouterStateContext.Provider value={null}>
        <RouteContext.Provider value={EMPTY_ROUTE}>
          <NavigationContext.Provider value={navigation}>
            <LocationContext.Provider value={location}>
              {children}
            </LocationContext.Provider>
          </NavigationContext.Provider>
        </RouteContext.Provider>
      </DataRouterStateContext.Provider>
    </DataRouterContext.Provider>
  )
}
