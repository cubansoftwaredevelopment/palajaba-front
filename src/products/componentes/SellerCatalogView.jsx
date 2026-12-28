import { useEffect, useRef, useState } from 'react'
import { pausePullToRefresh, resumePullToRefresh } from '../../shared/componentes/usePullToRefresh.js'
import SellerCatalogCategoryCard from './SellerCatalogCategoryCard.jsx'

function categoryIdFromPoint(x, y) {
  const node = document.elementFromPoint(x, y)
  return node?.closest?.('[data-catalog-category-id]')?.getAttribute('data-catalog-category-id') || ''
}

export default function SellerCatalogView({
  summary,
  selectedCategoryId,
  selectedProductIds,
  onToggleProduct,
  onShareSelected,
  onAddProduct,
  onViewProduct,
  onEditProduct,
  onDeleteProduct,
  onDeleteCategory,
  onOrganizeProducts,
  onMoveProduct,
  openCategoryIds = [],
  onToggleCategoryOpen,
  onKeepCategoriesOpen,
}) {
  const categories = summary.categories || []
  const canDragProducts = Boolean(onMoveProduct) && categories.length >= 2
  const [drag, setDrag] = useState(null)
  const [arrivingMove, setArrivingMove] = useState(null)
  const dragRef = useRef(null)

  useEffect(() => {
    dragRef.current = drag
  }, [drag])

  useEffect(() => {
    if (!arrivingMove) return undefined
    const timeout = window.setTimeout(() => setArrivingMove(null), 1100)
    return () => window.clearTimeout(timeout)
  }, [arrivingMove])

  useEffect(() => {
    if (!drag) return undefined

    function onPointerMove(event) {
      const current = dragRef.current
      if (!current || event.pointerId !== current.pointerId) return
      event.preventDefault()
      const overCategoryId = categoryIdFromPoint(event.clientX, event.clientY)
      setDrag((prev) => (prev ? { ...prev, overCategoryId } : prev))
    }

    function finishDrag(event) {
      const current = dragRef.current
      if (!current || (event.pointerId != null && event.pointerId !== current.pointerId)) return
      const targetCategoryId = categoryIdFromPoint(event.clientX, event.clientY) || current.overCategoryId
      setDrag(null)
      resumePullToRefresh()
      if (targetCategoryId && targetCategoryId !== current.fromCategoryId) {
        onKeepCategoriesOpen?.([current.fromCategoryId, targetCategoryId])
        setArrivingMove({ productId: current.product.id, toCategoryId: targetCategoryId })
        onMoveProduct?.(current.product, current.fromCategoryId, targetCategoryId)
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: false })
    window.addEventListener('pointerup', finishDrag)
    window.addEventListener('pointercancel', finishDrag)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', finishDrag)
      window.removeEventListener('pointercancel', finishDrag)
      resumePullToRefresh()
    }
  }, [drag, onKeepCategoriesOpen, onMoveProduct])

  function handleDragHandlePointerDown(event, product, fromCategoryId) {
    if (!canDragProducts || event.button) return
    event.preventDefault()
    event.stopPropagation()
    pausePullToRefresh()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    setDrag({
      pointerId: event.pointerId,
      product,
      fromCategoryId,
      overCategoryId: fromCategoryId,
    })
  }

  return (
    <div className={`flex flex-col rounded-2xl shadow-[0_2px_14px_rgba(89,128,44,0.06)] ${drag ? 'select-none' : ''}`}>
      {categories.map((category, index) => (
        <SellerCatalogCategoryCard
          key={category.id}
          category={category}
          index={index}
          count={categories.length}
          selectedProductIds={category.id === selectedCategoryId ? selectedProductIds : []}
          canDragProducts={canDragProducts}
          draggingProductId={drag?.product?.id || ''}
          dropActive={Boolean(drag && drag.overCategoryId === category.id && drag.fromCategoryId !== category.id)}
          forceOpen={Boolean(drag && drag.overCategoryId === category.id)}
          open={openCategoryIds.includes(category.id)}
          arrivingProductId={arrivingMove?.toCategoryId === category.id ? arrivingMove.productId : ''}
          onToggleOpen={onToggleCategoryOpen}
          onToggleProduct={onToggleProduct}
          onShareSelected={onShareSelected}
          onAddProduct={onAddProduct}
          onViewProduct={onViewProduct}
          onEditProduct={onEditProduct}
          onDeleteProduct={onDeleteProduct}
          onDeleteCategory={onDeleteCategory}
          onOrganizeProducts={onOrganizeProducts}
          onDragHandlePointerDown={handleDragHandlePointerDown}
        />
      ))}
    </div>
  )
}
