function installFavorite(){const e=document.createElement("section");e.className="lucey-save",e.setAttribute("aria-label","Save this blog"),e.innerHTML=`<style>
.lucey-save{grid-column:1/-1;min-width:0;display:flex;align-items:center;justify-content:center;flex-direction:row;gap:18px 28px;flex-wrap:wrap;justify-content:space-between;background:#fff4f8;border:2px solid #f8cfdf;border-radius:26px;color:#47263e;padding:20px clamp(16px,3vw,32px) 23px;text-align:center;box-sizing:border-box;position:absolute;z-index:2;left:50%;top:calc(100% + var(--wave-height)*.10);transform:translate(-50%,-50%);width:min(90%,740px);box-shadow:0 5px 14px #25102712}
.lucey-save strong{display:flex;align-items:center;gap:9px;font:800 21px/1.2 Montserrat,Arial,sans-serif}
.lucey-save a.ls-link{display:flex;align-items:center;justify-content:center;gap:10px;padding:10px 16px;min-height:52px;max-width:100%;box-sizing:border-box;border:2px solid #cc5485;box-shadow:0 3px #cc5485;border-radius:32px;background:#ffcee2;color:#492039;text-decoration:none;font:800 15px/1.25 Montserrat,Arial,sans-serif;text-align:center;text-wrap:balance}
.lucey-save svg{flex:none}
.lucey-save a.ls-link:hover{background:#ffbcd6;color:#492039}
.lucey-save a:focus-visible{outline:3px solid #70204e;outline-offset:5px}
@media(max-width:740px){
.author .lucey-save{flex-direction:column;justify-content:center;gap:12px;padding:16px 12px 19px;width:min(94%,460px)}
.author:has(.lucey-save) .bio{padding-bottom:83px}
.author:has(.lucey-save){margin-bottom:max(146px,20vw)}
}
@media(max-width:415px){.lucey-save a.ls-link{font-size:14px;padding:10px 12px;gap:7px}.lucey-save strong{font-size:19px}}
</style><strong><svg viewBox="0 0 20 20" width="25" height="25" aria-hidden="true" fill="#f22268"><path d="M10 17.25 3.08 10.3C-1.3 5.68 5.06-.13 9.1 3.94l.9.94.9-.94c4.04-4.07 10.4 1.74 6.02 6.36L10 17.25Z"></path></svg>Love this blog?</strong><a class="ls-link" href="https://www.google.com/preferences/favorites?q=luceyblog.com" target="_blank" rel="noopener noreferrer"><svg width="30" height="30" viewBox="0 0 36 36" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round"><path fill="#ffdb68" stroke="#793e37" stroke-width="1.9" d="M16.3 3.6Q17.4.8 19 4L23 12Q35 12 33 15L25 22Q29 35 25 32L17 27Q5 36 8 29L10 21Q-2 14 4 13L13 12Z"></path><path stroke="#fff8df" stroke-width="2.3" d="M14 15Q16 15 17 10M9 16L10 16"></path></svg><span>Add Lucey.Blog to Google Favorites</span></a>`;const t=document.querySelector(".author");if(!(!t||!t.querySelector(".bio-copy small")))return t.insertBefore(e,t.lastElementChild),()=>e.remove()}
;installFavorite();