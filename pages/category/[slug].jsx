import Journal from '../../components/Journal'
import {siteData} from '../../lib/book.mjs'
export function getStaticPaths(){
  return {paths:siteData().props.categories.map(({slug})=>({params:{slug}})),fallback:false}
}
export function getStaticProps({params}){return siteData('',params.slug)}
export default Journal
