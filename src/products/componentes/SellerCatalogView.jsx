import SellerCatalogCategoryCard from './SellerCatalogCategoryCard.jsx'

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
}) {
  const categories = summary.categories || []

  return (
    <div className="flex flex-col rounded-2xl shadow-[0_2px_14px_rgba(89,128,44,0.06)]">
      {categories.map((category, index) => (
        <SellerCatalogCategoryCard
          key={category.id}
          category={category}
          index={index}
          count={categories.length}
          selectedProductIds={category.id === selectedCategoryId ? selectedProductIds : []}
          onToggleProduct={onToggleProduct}
          onShareSelected={onShareSelected}
          onAddProduct={onAddProduct}
          onViewProduct={onViewProduct}
          onEditProduct={onEditProduct}
          onDeleteProduct={onDeleteProduct}
          onDeleteCategory={onDeleteCategory}
          onOrganizeProducts={onOrganizeProducts}
        />
      ))}
    </div>
  )
}
