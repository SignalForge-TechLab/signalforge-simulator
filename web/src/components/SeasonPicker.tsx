import { ChoicePicker } from './ChoicePicker'
import { seasons, levels, type ProfileKey } from '../simulation/dispatch'
import { profiles } from '../simulation/solarProfiles'
import { Icon } from './Icon'
import { useOperation } from './Operation'

type Season = keyof typeof seasons
const keys = Object.keys(seasons) as Season[]
const months = { annual: '1~12월', summer: '6~8월', winter: '12~2월' }
const icons = { annual: 'calendar', summer: 'leaf', winter: 'snow' } as const

// 세 장의 작은 풍경은 구분용 아이콘이다. 발전량은 아래에서 대표일 자료를 그대로 읽는다.
function Landscape({ season }: {season: Season}) {
  const snow = season === 'winter'
  const summer = season === 'summer'
  return <svg aria-hidden="true" viewBox="0 0 60 44" className="choice-art" data-scene={season}>
    <circle cx={summer ? 44 : 16} cy={summer ? 12 : 15} r="10" fill="white" opacity=".28"/>
    <circle cx={summer ? 44 : 16} cy={summer ? 12 : 15} r="6.5" fill={snow ? '#fff' : '#ffbf54'}/>
    {snow ? <>
      <path fill="#749cd4" d="M0 34 18 18 25 24 40 6 60 29V44H0Z"/>
      <path fill="#fff" d="m30 18 10-12 11 13-7-3-4 3-5-4z"/>
      <path fill="#b9d7f4" d="M0 24Q24 29 46 18L60 15V44H0Z"/>
      <path fill="#f6fcff" d="M0 29Q15 21 32 29T60 28V44H0Z"/>
      <path fill="#4979ad" d="m12 14 5 10h-2l4 7H5l4-7H7zM22 22l5 11H17z"/>
    </> : <>
      <path fill={summer ? '#70baa1' : '#d9aa76'} d="M0 32Q12 12 29 22T60 18V44H0Z"/>
      <path fill={summer ? '#279682' : '#829a9b'} d="M0 32Q26 23 44 27L60 30V44H0Z"/>
      <path fill={summer ? '#b7de75' : '#f5cb8e'} d="M0 24Q12 28 23 34T60 31V44H0Z"/>
      <path fill={summer ? '#107668' : '#456679'} d="M0 36Q13 41 32 34T60 31V44H0ZM45 27l3-9 3 9h-2v6h-2v-6z"/>
    </>}
  </svg>
}

export function SeasonPicker() {
  const { solar, choose } = useOperation()
  const season = solar.season as Season
  return <ChoicePicker<Season> kind="season" title="계절 선택"
    hint={levels[solar.level as keyof typeof levels] + ' 대표일 발전량'} value={season}
    onSelect={k => choose((k + '_' + solar.level) as ProfileKey)}
    items={keys.map(key => ({
      key, label:seasons[key], detail:months[key], art:<Landscape season={key}/>,
      tone:key === 'winter' ? 'blue' : key === 'summer' ? 'green' : 'amber',
      energy:profiles[(key + '_' + solar.level) as ProfileKey].kwh,
    }))}>
    <Icon name={icons[season]} size={17} />
    <span>계절</span><b>{seasons[season]}</b>
  </ChoicePicker>
}
