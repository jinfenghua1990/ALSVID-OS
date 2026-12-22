import React, { useEffect, useId, useRef, useState } from 'react';
import { PRODUCT_COMPONENT_STYLES } from './design-module-registry.js';
import './product-component-picker.css';

export function ProductComponentIllustration({ field, value, image }) {
  const purchase = field === 'purchaseLayout';
  const flatShowcase = field === 'flatShowcaseLayout';
  if (flatShowcase) {
    return <span className="product-component-illustration is-flat" data-layout={value} aria-hidden="true">
      <span className="product-component-illustration__flat-top">
        <span className="product-component-illustration__flat-gallery">
          <span className="product-component-illustration__media">{image && <img src={image} alt="" loading="lazy"/>}</span>
          <span className="product-component-illustration__thumbs"><i/><i/><i/><i/></span>
        </span>
        <span className="product-component-illustration__controls">
          <i/><i/><i/><i/>
        </span>
      </span>
      {value === 'flat-full' && <span className="product-component-illustration__flat-grid"><i/><i/><i/><i/></span>}
    </span>;
  }
  return <span className={`product-component-illustration ${purchase ? 'is-purchase' : 'is-core'}`} data-layout={value} aria-hidden="true">
    {purchase ? <>
      <span className="product-component-illustration__media">
        {image && <img src={image} alt="" loading="lazy"/>}
      </span><span className="product-component-illustration__controls">
        <i/><i/><i/><i/>
      </span>
    </> : Array.from({ length: 4 }, (_, index) => <span className="product-component-illustration__metric" key={index}><i/><i/></span>)}
  </span>;
}

export default function ProductComponentPicker({ field, label, value, publishedValue, savedValue, image, disabled, onChange }) {
  const [search, setSearch] = useState('');
  const name = useId();
  const options = PRODUCT_COMPONENT_STYLES[field];
  const query = search.trim().toLowerCase();
  const visibleOptions = options.filter(([id, title, detail]) => [id, title, detail].some(text => text.toLowerCase().includes(query)));

  return <fieldset className="product-component-picker" disabled={disabled}>
    <legend>{label}</legend>
    <input className="product-component-picker__search" type="search" aria-label={`搜索${label}`}
      placeholder="搜索名称或布局" value={search} onChange={event => setSearch(event.target.value)}/>
    {visibleOptions.length ? <div className="product-component-picker__options">
      {visibleOptions.map(([id, title, detail]) => {
        const statuses = [
          id === publishedValue && '线上使用',
          id === savedValue && id !== publishedValue && '已存草稿',
          id === value && id !== savedValue && '当前试选',
        ].filter(Boolean);
        return <label className="product-component-picker__option" key={id}>
          <input type="radio" name={name} value={id} checked={id === value} onChange={() => onChange(id)} aria-label={title}/>
          <span className="product-component-picker__card">
            <ProductComponentIllustration field={field} value={id} image={image}/>
            <span className="product-component-picker__text">
              <strong>{title}</strong>
              <span>{detail}</span>
              {statuses.length > 0 && <small>{statuses.join(' · ')}</small>}
            </span>
          </span>
        </label>;
      })}
    </div> : <p className="hint" role="status">没有找到匹配的组件。</p>}
  </fieldset>;
}

export function ProductComponentPreview({ origin, slug, locale, device, field, value }) {
  const target = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(target.current);
    return () => observer.disconnect();
  }, []);
  const logicalWidth = device === 'mobile' ? 390 : 1200;
  const scale = width > 0 ? Math.min(width / logicalWidth, 1) : 0;
  const label = PRODUCT_COMPONENT_STYLES[field].find(([id]) => id === value)?.[1];
  const params = new URLSearchParams({ componentPreview: field, style: value });
  const src = origin && slug ? `${origin}/${locale}/e-bikes/${encodeURIComponent(slug)}?${params}` : '';
  return <section className="product-component-trial-preview" aria-label="组件预览">
    <div className="product-component-trial-preview__heading"><strong>组件预览</strong><span>{label} · {device === 'mobile' ? '移动端' : 'PC'}</span></div>
    <div ref={target} className="product-component-trial-preview__viewport">
      {src && scale > 0 ? <iframe title={`${label}组件预览`} src={src} referrerPolicy="no-referrer"
        style={{width:logicalWidth,height:320 / scale,transform:`scale(${scale})`}}/> : <p className="hint">等待连接当前车型预览。</p>}
    </div>
  </section>;
}
