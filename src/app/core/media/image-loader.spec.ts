import { supabaseImageLoader } from './image-loader';

describe('supabaseImageLoader', () => {
  const object = 'https://abc.supabase.co/storage/v1/object/public/media/posts/lamp.jpg';

  it('rewrites bucket objects to the resize endpoint', () => {
    expect(supabaseImageLoader({ src: object, width: 640 })).toBe(
      'https://abc.supabase.co/storage/v1/render/image/public/media/posts/lamp.jpg?width=640&quality=75&resize=contain',
    );
  });

  it('leaves other hosts and width-less requests alone', () => {
    expect(supabaseImageLoader({ src: 'https://picsum.photos/seed/x/1600/900', width: 640 })).toBe('https://picsum.photos/seed/x/1600/900');
    expect(supabaseImageLoader({ src: object })).toBe(object);
  });
});
