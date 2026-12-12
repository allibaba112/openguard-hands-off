// WEB TEST HARNESS ONLY: draws a phone status bar with a punch-hole camera and a gesture pill over the
// injected insets, so screenshots show whether anything sits under them.
import { View, Text } from 'react-native'
const h = (
  globalThis as unknown as {
    __HANDS_OFF_HARNESS__?: { deviceChrome?: boolean; insets?: { top: number; bottom: number } }
  }
).__HANDS_OFF_HARNESS__
export function DeviceChrome() {
  if (!h?.deviceChrome || !h.insets) return null
  return (
    <>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: h.insets.top,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 22,
          backgroundColor: 'rgba(0,0,0,0.18)',
        }}
      >
        <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>2:41</Text>
        <View
          style={{
            position: 'absolute',
            left: '50%',
            marginLeft: -6,
            top: (h.insets.top - 12) / 2,
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: '#000',
            borderWidth: 1,
            borderColor: '#333',
          }}
        />
        <Text style={{ color: '#fff', fontSize: 12 }}>5G ▮▮▮ 82%</Text>
      </View>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: h.insets.bottom,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View style={{ width: 108, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.75)' }} />
      </View>
    </>
  )
}
