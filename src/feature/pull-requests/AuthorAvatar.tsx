type Props = {
  login: string;
};

// GitHub のアバター画像を API を呼ばずに直接表示する
export function AuthorAvatar({ login }: Props) {
  return (
    <img
      className="author-avatar"
      src={`https://github.com/${encodeURIComponent(login)}.png?size=32`}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      onError={(e) => {
        e.currentTarget.style.display = "none";
      }}
    />
  );
}
