export function filterSellerMensajeros(items, { search = '', vehicleType = '' } = {}) {
  const needle = String(search || '').trim().toLocaleLowerCase()
  return (Array.isArray(items) ? items : []).filter((item) => {
    const matchesSearch = !needle || [item.first_name, item.last_name, item.phone, item.username]
      .some((value) => String(value || '').toLocaleLowerCase().includes(needle))
    const matchesVehicle = !vehicleType || (item.vehicle_types || []).includes(vehicleType)
    return matchesSearch && matchesVehicle
  })
}
