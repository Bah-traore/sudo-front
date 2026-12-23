import type { ReactNode } from 'react'
import type { DeviceSize } from './previewStore'

interface PhoneFrameProps {
  device: DeviceSize
  children: ReactNode
  className?: string
}

export function PhoneFrame({ device, children, className = '' }: PhoneFrameProps) {
  return (
    <div
      className={`phone-frame ${className}`}
      style={{
        width: `${device.width}px`,
        height: `${device.height}px`,
      }}
    >
      <div className="phone-frame-border">
        <div className="phone-frame-notch" />
        <div className="phone-frame-screen">
          <div className="phone-frame-status-bar">
            <span className="phone-frame-time">9:41</span>
            <div className="phone-frame-icons">
              <span className="phone-frame-signal" />
              <span className="phone-frame-wifi" />
              <span className="phone-frame-battery" />
            </div>
          </div>
          <div className="phone-frame-content">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
