import {useState,useRef,useEffect} from 'react'

export const clips = {kick:'kick.wav',hihat:'hihat.wav',snare:'snare.wav',cowbell:'cowbell.wav',
  pop:'pop-down.mp3',portfolio:'plunger-immediate.mp3',fanfare:'fanfare.mp3'}

// These URLs are relative to the host root, including when playing from /post/blog-4/.
export function useAudio(){
  const players=useRef(new Map())
  const [error,setError]=useState('')
  useEffect(()=>{
    const bank=players.current
    return ()=>{ for(const player of bank.values())player.pause();bank.clear() }
  },[])
  return {error,play(name){
    if(!clips[name])return
    const bank=players.current
    let player=bank.get(name)
    if (!player || player.error){
      player=new Audio('/sounds/'+clips[name])
      player.volume=name==='pop' ? 0.42 : 0.78
      bank.set(name,player)
    }
    setError('')
    try {
      player.currentTime=0
      player.play()?.catch(e=>{
        if(e.name!=='AbortError')setError('Sound could not play. Check the sound settings and try again.')
      })
    }catch{setError('The sound file could not be opened.')}
  }}
}
export function Drums({play}){
  return <section className="drums" aria-label="Play me a song">
    <h2>Play me a song</h2>
    <div>{['kick','hihat','snare','cowbell'].map((name,i)=>
      <button key={name} type="button" aria-label={name} title={name}
        onPointerDown={e=>{if(e.button===0)play(name)}}
        onClick={e=>{if(e.detail===0)play(name)}}>{'CDEF'[i]}</button>)}</div>
  </section>
}
