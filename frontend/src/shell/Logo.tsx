export function Logo({ className }: { className?: string }) {
	return (
		<svg
			className={className}
			viewBox="0 0 24 24"
			fill="none"
			strokeWidth="2.4"
			strokeLinecap="round"
			aria-hidden="true"
		>
			<path d="M2 6c8 0 8 6 14 6" stroke="var(--pub)" />
			<path d="M2 18c8 0 8-6 14-6" stroke="var(--ip)" />
			<circle cx="19" cy="12" r="3" fill="var(--text)" />
		</svg>
	);
}
