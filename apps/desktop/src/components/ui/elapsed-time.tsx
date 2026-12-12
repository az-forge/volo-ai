import { useEffect, useState } from "react";
import { formatDuration } from "@/lib/app-helpers";

function ElapsedTime() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="ml-auto font-mono text-xs tabular-nums">{formatDuration(seconds)}</span>;
}

export { ElapsedTime };
