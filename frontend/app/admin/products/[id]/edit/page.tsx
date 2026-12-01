'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { ProductForm } from '../../../../../components/admin/ProductForm'
import { ProductPhotosEditor } from '../../../../../components/admin/ProductPhotosEditor'
import { api, ApiError } from '../../../../../lib/api'
import type { Product } from '../../../../../lib/types'
import { CardListSkeleton } from '../../../../../components/Skeleton'

export default function EditProductPage() {
  const params = useParams<{ id: string }>()
  const [product, setProduct] = useState<Product | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    // Admin lookup: the public endpoint hides archived products, which must stay editable.
    api.get<Product>(`/admin/products/${params.id}`).then(setProduct).catch(err => setError(err instanceof ApiError ? err.message : 'Product not found.'))
  }, [params.id])

  return (
    <>
      <h1 className="admin-title">Edit product</h1>
      {error && <div className="alert alert-error">{error}</div>}
      {!error && !product && <CardListSkeleton count={2} label="Loading product…" />}
      {product && <ProductForm product={product} />}
      {product && <ProductPhotosEditor product={product} />}
    </>
  )
}
